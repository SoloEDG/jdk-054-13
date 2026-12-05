import type { Field, Landscape, SlopeId } from "../../../shared/document";
import { resistanceAt } from "../model/config";
import { capSlotOf, columnStrength, topBand } from "../model/column";
import { scanRoofs } from "./roof";

export type BandInspect = {
  band: number;
  role: string;
  kind: "soft" | "hard";
  /** Planned thickness of this band in the initial plan. */
  planned: number;
  /** Thickness still in place here. */
  remaining: number;
  /** True boundary elevations (bottom / top). */
  bottom: number;
  top: number;
  /** Strength at this cell. */
  strength: number;
  /** Share of this band that has been removed by each process. */
  eroded: number;
  excavated: number;
  broken: number;
  /** Is the band exposed at the surface here, or buried under a roof? */
  exposed: boolean;
  /** Is this the band the waterfall lands on? */
  landing: boolean;
};

export type CellInspect = {
  slope: SlopeId;
  cell: number;
  x: number;
  y: number;
  surface: number;
  rockTop: number;
  capDeck: number;
  /** Hollow thickness hanging under the cap. */
  hollow: number;
  loose: number;
  /** The band the river currently touches. */
  openBand: number;
  /** Mean remaining-column hardness. */
  hardness: number;
  /** Longest unsupported cap run in the neighbourhood. */
  roofSpan: number;
  roofLimit: number;
  /** Is this cell part of a failing roof patch? */
  failingRoof: boolean;
  bands: BandInspect[];
};

export function inspectCell(state: Landscape, slope: SlopeId, cell: number): CellInspect {
  const size = state.size;
  const bands = state.strata.bands.length;
  const roofs = scanRoofs(state, state.strata.capOverhang);
  const openBand = topBand(state, cell);
  const items: BandInspect[] = [];
  let elevation = state.base[cell];
  for (let band = 0; band < bands; band++) {
    const slot = cell * bands + band;
    const spec = state.strata.bands[band];
    const bottom = elevation;
    elevation += state.thickness[slot];
    const top = elevation + (band === bands - 1 ? state.void[cell] : 0);
    items.push({
      band,
      role: spec.role,
      kind: spec.kind,
      planned: spec.thickness,
      remaining: state.thickness[slot],
      bottom,
      top,
      strength: resistanceAt(state.strata, cell, band),
      eroded: state.eroded[slot],
      excavated: state.excavated[slot],
      broken: state.broken[slot],
      exposed: openBand === band && state.void[cell] <= 0.03,
      landing: openBand === band && state.void[cell] > 0.03,
    });
  }
  let span = roofs.spans[cell];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const x = cell % size + dx;
      const y = Math.floor(cell / size) + dy;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      span = Math.max(span, roofs.spans[y * size + x]);
    }
  }
  return {
    slope,
    cell,
    x: cell % size,
    y: Math.floor(cell / size),
    surface: state.bed[cell],
    rockTop: state.bed[cell] - state.loose[cell],
    capDeck: state.top[capSlotOf(state, cell)],
    hollow: state.void[cell],
    loose: state.loose[cell],
    openBand,
    hardness: columnStrength(state, cell),
    roofSpan: span,
    roofLimit: roofs.limit,
    failingRoof: roofs.failing[cell] === 1,
    bands: items,
  };
}

/** Lighting for one drawn cell: cap, exposed band, roof or bare rock. */
export function bandColor(
  state: Landscape,
  cell: number,
  view: "strata" | "surface",
): [number, number, number] {
  const bands = state.strata.bands.length;
  const hard: [number, number, number] = [126, 134, 149];
  const soft: [number, number, number] = [187, 154, 106];
  if (view === "surface") {
    const open = topBand(state, cell);
    if (open < 0) return [102, 108, 100];
    const spec = state.strata.bands[open];
    return spec.kind === "hard" ? hard : soft;
  }
  // Cross-section: show the band that carries the surface, roof included.
  const cap = state.thickness[capSlotOf(state, cell)];
  if (cap > 0.02) {
    const spec = state.strata.bands[bands - 1];
    return spec.kind === "hard" ? hard : soft;
  }
  const open = topBand(state, cell);
  if (open < 0) return [96, 102, 96];
  const spec = state.strata.bands[open];
  return spec.kind === "hard" ? hard : soft;
}

export function roofOverlay(state: Landscape) {
  return scanRoofs(state, state.strata.capOverhang);
}

export function fieldOf(state: Landscape, key: "void" | "loose" | "water" | "flow"): Field {
  return state[key];
}
