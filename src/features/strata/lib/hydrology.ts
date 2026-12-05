import type { Field, Landscape, Weather } from "../../../shared/document";

export type Routing = {
  /** Cell receiving this cell's water, -1 when it leaves the model. */
  receiver: Field;
  /** Downslope drop to the receiver, 0 on the outlet. */
  slope: Field;
  /** Accumulated discharge through the cell, in water units per step. */
  accum: Field;
  /** Water standing on the cell this step. */
  water: Field;
  /** Total discharge that left the outlet. */
  outWater: number;
  /** Cells in descending elevation order (upstream -> downstream). */
  order: number[];
};

/**
 * Steepest-descent routing with flow accumulation.  Rain lands on the visible
 * surface only: a cap bridging a hollow is still the surface, so the drop is
 * caught by the roof and runs off its edge; it never reaches the seam below.
 * The accumulated discharge drives incision later in the step.
 */
export function route(state: Landscape, weather: Weather, dt: number): Routing {
  const cells = state.size * state.size;
  const size = state.size;
  const receiver = new Array<number>(cells).fill(-1);
  const slope = new Array<number>(cells).fill(0);
  const surface = new Array<number>(cells);
  for (let index = 0; index < cells; index++) surface[index] = state.bed[index] + state.water[index];

  for (let index = 0; index < cells; index++) {
    if (index >= cells - size) continue; // outlet row drains directly
    let best = -1;
    let drop = 1e-6;
    const x = index % size;
    const y = Math.floor(index / size);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const other = ny * size + nx;
      const gap = surface[index] - surface[other];
      if (gap > drop) {
        drop = gap;
        best = other;
      }
    }
    receiver[index] = best;
    slope[index] = best >= 0 ? drop : 0;
  }

  // Descending elevation so every cell is processed after its upstream cells.
  const order = Array.from({ length: cells }, (_, index) => index).sort(
    (a, b) => surface[b] - surface[a],
  );

  const rain = Math.max(0, weather.rain * dt);
  const accum = new Array<number>(cells).fill(0);
  let outWater = state.outWater;
  for (const index of order) {
    const here = rain + accum[index];
    accum[index] = here;
    if (receiver[index] >= 0) {
      accum[receiver[index]] += here;
    } else {
      outWater += here;
    }
  }

  // Standing water is a display depth derived from discharge, capped so a
  // pool never covers the relief it sits in.
  const water = new Array<number>(cells);
  for (let index = 0; index < cells; index++) {
    water[index] = Math.min(0.55, accum[index] * 0.018);
  }
  return { receiver, slope, accum, water, outWater, order };
}

/** Slope factor used by the stream-power law: flat ground does no work. */
export function slopePower(gradient: number) {
  return Math.min(1, Math.max(0.02, gradient * 2.6));
}
