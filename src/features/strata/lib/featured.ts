import type { Landscape, SlopeId } from "../../../shared/document";
import { topBand } from "../model/column";

/**
 * The column worth pointing at for a headline: the deepest hollow under a
 * still-hanging cap, or - before any hollow exists - the column with the most
 * intact cap.  Used to seed the inspector so the right-hand panel is
 * informative from the very first frame.
 */
export function featuredCell(state: Landscape, slope: SlopeId) {
  let best = 0;
  let bestValue = state.void[0];
  for (let index = 0; index < state.void.length; index++) {
    if (state.void[index] > bestValue) {
      bestValue = state.void[index];
      best = index;
    }
  }
  if (bestValue > 0.03) return { slope, cell: best };
  const bands = state.strata.bands.length;
  let richest = 0;
  let richestValue = -1;
  for (let index = 0; index < state.size * state.size; index++) {
    const top = topBand(state, index);
    const remaining = top < 0 ? 0 : state.thickness[index * bands + top];
    if (remaining > richestValue) {
      richestValue = remaining;
      richest = index;
    }
  }
  return { slope, cell: richest };
}
