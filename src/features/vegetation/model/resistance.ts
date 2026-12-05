import type { Landscape } from "../../../shared/document";

/**
 * Plant cover slows runoff but never changes which rock is exposed.  The
 * erosion step multiplies its wash term by `coverFactor`, so grass buys time
 * without ever hiding or revealing a layer.
 */
export function vegetationResistance(state: Landscape) {
  return state.plants.map((cover) => 1 - cover * 0.8);
}

export function coverFactor(state: Landscape, index: number) {
  return 1 - state.plants[index] * 0.6;
}

export function resistanceField(state: Landscape) {
  return vegetationResistance(state);
}
