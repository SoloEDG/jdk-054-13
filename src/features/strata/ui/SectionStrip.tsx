import { useEffect, useRef } from "react";
import type { Landscape, SlopeId } from "../../../shared/document";
import { capSlotOf } from "../model/column";
import { scanRoofs } from "../lib/roof";

/**
 * A true side section along one row of the slope.  Each column is drawn to
 * scale from the basement up: remaining bands in their real thickness, the
 * void hanging under the cap, the cap deck itself, loose debris, and water.
 * That makes the layer boundaries, the material already taken away, and the
 * unsupported roof span readable in one strip.
 */
export function SectionStrip({
  state,
  row,
  slope,
  pick,
  onPick,
}: {
  state: Landscape;
  row: number;
  slope: SlopeId;
  pick: number;
  onPick?: (cell: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const width = canvas.width;
    const height = canvas.height;
    const context = canvas.getContext("2d")!;
    context.clearRect(0, 0, width, height);
    context.fillStyle = "#eef1ea";
    context.fillRect(0, 0, width, height);

    const size = state.size;
    const bands = state.strata.bands.length;
    const roofs = scanRoofs(state, state.strata.capOverhang);
    const values: number[] = [];
    for (let x = 0; x < size; x++) values.push(state.base[row * size + x]);
    for (let x = 0; x < size; x++) values.push(state.bed[row * size + x]);
    const low = Math.min(...values) - 0.2;
    const high = Math.max(...values) + 0.4;
    const scale = (height - 26) / Math.max(0.01, high - low);
    const baseY = height - 12;

    const cellWidth = width / size;
    for (let x = 0; x < size; x++) {
      const index = row * size + x;
      const left = x * cellWidth;
      let cursor = baseY;
      for (let band = 0; band < bands; band++) {
        const thickness = state.thickness[index * bands + band];
        if (thickness <= 1e-7) continue;
        const width2 = thickness * scale;
        cursor -= width2;
        context.fillStyle = band === bands - 1 ? "#7d8798" : band === bands - 2 ? "#bda172" : "#9aa2ae";
        context.fillRect(left, cursor, cellWidth, width2);
        context.fillStyle = "#ffffff55";
        context.fillRect(left, cursor, cellWidth, 1);
      }
      // Void under the hanging cap, between the stack and the roof deck.
      const hollow = state.void[index];
      // The column drawn is rock + debris; the hollow lifts the roof deck.
      // scale the stack first, then add the gap, so the deck sits above the
      // stack by exactly the missing thickness.
      if (hollow > 0.015) {
        const room = hollow * scale;
        cursor -= room;
        context.fillStyle = "#3a342c";
        context.fillRect(left, cursor, cellWidth, room);
      }
      // Roof deck floats above the void.
      const cap = state.thickness[capSlotOf(state, index)];
      if (hollow > 0.015 && cap > 0.02) {
        const deck = cap * scale;
        cursor -= deck;
        context.fillStyle = "#7d8798";
        context.fillRect(left, cursor, cellWidth, deck);
        context.fillStyle = "#ffffff66";
        context.fillRect(left, cursor, cellWidth, 1);
      }
      if (state.loose[index] > 0.02) {
        const debris = Math.min(14, state.loose[index] * scale);
        cursor -= debris;
        context.fillStyle = "#c7b48d";
        context.fillRect(left, cursor, cellWidth, debris);
      }
      const water = Math.min(10, state.water[index] * 18);
      if (water > 0.4) {
        context.fillStyle = "#2f719dcc";
        context.fillRect(left, cursor - water, cellWidth, water);
      }
      if (roofs.failing[index]) {
        context.fillStyle = "#b34226";
        context.fillRect(left, cursor - 2, cellWidth, 2);
      }
      if (x === pick % size) {
        context.fillStyle = "#1d1a16";
        context.fillRect(left, 0, 1, height);
      }
      if (x % 8 === 0) {
        context.fillStyle = "#94a091";
        context.fillRect(left, baseY + 1, 1, 11);
      }
    }
    context.fillStyle = "#7c8a7d";
    context.font = "9px monospace";
    context.fillText(`第 ${row} 行 · 基岩面 ${low.toFixed(1)} – 地表 ${high.toFixed(1)}`, 6, 11);
  }, [state, row, pick, slope, onPick]);

  return (
    <div className="section-strip">
      <canvas
        ref={ref}
        width={640}
        height={190}
        aria-label={`${slope} 坡第 ${row} 行地层剖面`}
        onPointerDown={(event) => {
          if (!onPick) return;
          const box = event.currentTarget.getBoundingClientRect();
          const x = Math.floor(((event.clientX - box.left) / box.width) * state.size);
          if (x >= 0 && x < state.size) onPick(x + row * state.size);
        }}
      />
    </div>
  );
}
