import type { Landscape, ViewMode } from "../../../shared/document";
import { capSlotOf, topBand } from "../model/column";
import { scanRoofs } from "./roof";

const HARD: [number, number, number] = [124, 132, 146];
const SOFT: [number, number, number] = [188, 156, 110];

/**
 * Paints one slope.
 *
 * `surface` : what a camera sees - rock colour by exposed layer, debris, plants.
 * `strata`  : a cutaway through the surface.  Each 8x8 block is split into the
 *             remaining bands in true proportion, so the layer boundaries of
 *             this column are literally drawn; a hollow under a hanging roof
 *             is a dark cavity with the cap deck as its lid.
 * `water` / `flow` : surface view tinted by discharge so the waterfall lip and
 *             plunge point read clearly.
 *
 * The per-slope seed only perturbs colour noise, never geometry, so two slopes
 * with identical initial relief stay visually comparable.
 */
export function drawStrata(
  canvas: HTMLCanvasElement,
  state: Landscape,
  view: ViewMode,
  seed: number,
  inspect: number | null,
  brush?: { cell: number; radius: number } | null,
) {
  const size = state.size;
  canvas.width = size * 8;
  canvas.height = size * 8;
  const context = canvas.getContext("2d")!;
  const roofs = view === "strata" ? scanRoofs(state, state.strata.capOverhang) : null;

  for (let index = 0; index < size * size; index++) {
    const x = index % size;
    const y = Math.floor(index / size);
    const east = state.bed[y * size + Math.min(size - 1, x + 1)];
    const south = state.bed[Math.min(size - 1, y + 1) * size + x];
    const shade = clamp(
      1 + (state.bed[index] - east) * 0.8 + (state.bed[index] - south) * 0.55,
      0.62,
      1.24,
    );

    if (view === "strata") {
      drawColumn(context, state, index, x, y, shade, seed);
      if (roofs?.failing[index]) outline(context, x, y, "rgba(178, 66, 38, .85)");
      if (inspect === index) outline(context, x, y, "rgba(20, 18, 14, .95)");
      continue;
    }

    let color = surfaceColor(state, index, seed);
    if (state.loose[index] > 0.02) {
      color = mix(color, [199, 181, 139], Math.min(0.78, 0.3 + state.loose[index] * 2.2));
    }
    if (view === "water") color = mix(color, [41, 115, 158], Math.min(0.92, state.water[index] * 6));
    if (view === "flow") color = mix(color, [30, 91, 140], Math.min(0.94, Math.sqrt(state.flow[index]) * 0.14));
    if (view === "surface" && state.plants[index] > 0.03) {
      color = mix(color, [66, 124, 82], Math.min(0.7, state.plants[index]));
    }
    context.fillStyle = rgb(color, shade);
    context.fillRect(x * 8, y * 8, 8, 8);
    if (inspect === index) outline(context, x, y, "rgba(20, 18, 14, .95)");
  }
  if (brush) brushRing(context, brush.cell, brush.radius, size);
}

/** Soft ring showing the brush footprint on the slope. */
function brushRing(
  context: CanvasRenderingContext2D,
  cell: number,
  radius: number,
  size: number,
) {
  const x = (cell % size) * 8 + 4;
  const y = Math.floor(cell / size) * 8 + 4;
  context.beginPath();
  context.arc(x, y, radius * 8, 0, Math.PI * 2);
  context.strokeStyle = "rgba(163, 78, 39, .75)";
  context.lineWidth = 1.5;
  context.setLineDash([4, 3]);
  context.stroke();
  context.setLineDash([]);
}

function drawColumn(
  context: CanvasRenderingContext2D,
  state: Landscape,
  index: number,
  x: number,
  y: number,
  shade: number,
  seed: number,
) {
  const bands = state.strata.bands.length;
  const open = topBand(state, index);
  const jitter = (pixelNoise(index, seed) - 0.5) * 9;

  // Hollow under a hanging roof: a dark cavity, roof deck drawn as a lid.
  if (state.void[index] > 0.02) {
    const deck = state.thickness[capSlotOf(state, index)] > 0.02 ? 2 : 0;
    context.fillStyle = rgb([54, 48, 41], 1);
    context.fillRect(x * 8, y * 8 + deck, 8, 8 - deck);
    context.fillStyle = rgb(deck > 0 ? HARD : SOFT, shade);
    context.fillRect(x * 8, y * 8, 8, Math.max(deck, 1));
    if (deck > 0) {
      context.fillStyle = "rgba(35, 28, 20, .3)";
      context.fillRect(x * 8, y * 8 + deck - 1, 8, 1);
    }
    return;
  }

  if (open < 0) {
    context.fillStyle = rgb([96, 100, 90], shade);
    context.fillRect(x * 8, y * 8, 8, 8);
    return;
  }
  const spec = state.strata.bands[open];
  const tone = spec.kind === "hard" ? HARD : SOFT;
  context.fillStyle = rgb([tone[0] + jitter, tone[1] + jitter * 0.7, tone[2]], shade);
  context.fillRect(x * 8, y * 8, 8, 8);
  // A thin seam of the next band showing through marks a true boundary.
  if (open > 0 && state.thickness[index * bands + open - 1] > 1e-7) {
    const under = state.strata.bands[open - 1];
    if (under.kind !== spec.kind) {
      context.fillStyle = rgb(under.kind === "hard" ? HARD : SOFT, shade * 0.9);
      context.fillRect(x * 8, y * 8 + 7, 8, 1);
    }
  }
}

function surfaceColor(state: Landscape, index: number, seed: number): [number, number, number] {
  const open = topBand(state, index);
  if (open < 0) return [102, 106, 96];
  const spec = state.strata.bands[open];
  const tone = spec.kind === "hard" ? HARD : SOFT;
  const jitter = (pixelNoise(index, seed) - 0.5) * 8;
  return [tone[0] + jitter, tone[1] + jitter * 0.8, tone[2] + jitter * 0.5];
}

function outline(context: CanvasRenderingContext2D, x: number, y: number, color: string) {
  context.strokeStyle = color;
  context.lineWidth = 1.5;
  context.strokeRect(x * 8 - 1, y * 8 - 1, 10, 10);
}

function mix(a: number[], b: number[], t: number): [number, number, number] {
  return [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t];
}

function rgb(color: number[], shade: number) {
  return `rgb(${color.map((value) => Math.max(0, Math.min(255, Math.round(value * shade)))).join(",")})`;
}

function clamp(value: number, low: number, high: number) {
  return Math.max(low, Math.min(high, value));
}

function pixelNoise(index: number, seed: number) {
  let value = (index * 92821 + seed * 68917) >>> 0;
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d) >>> 0;
  value = Math.imul(value ^ (value >>> 12), 0x297a2d39) >>> 0;
  return ((value ^ (value >>> 15)) >>> 0) / 0xffffffff;
}
