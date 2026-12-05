import type { Twin } from "../../../shared/document";
import { solidLedger } from "../../river/lib/budget";

/**
 * Twin invariants used by the UI banner:
 *  - initial surface heights match cell by cell,
 *  - the thickness-weighted mean hardness matches,
 *  - solid mass still closes band by band.
 */
export function twinInvariants(initial: Twin, twin: Twin) {
  let maxHeightDelta = 0;
  for (let index = 0; index < initial.A.bed.length; index++) {
    maxHeightDelta = Math.max(maxHeightDelta, Math.abs(initial.A.bed[index] - initial.B.bed[index]));
  }
  const hardnessA = ledgerHardness(initial.A);
  const hardnessB = ledgerHardness(initial.B);
  const residualA = solidLedger(twin.A).totalResidual;
  const residualB = solidLedger(twin.B).totalResidual;
  return { maxHeightDelta, hardnessDelta: Math.abs(hardnessA - hardnessB), residualA, residualB };
}

function ledgerHardness(state: Twin["A"]) {
  const bands = state.strata.bands.length;
  let weight = 0;
  let height = 0;
  for (let index = 0; index < state.size * state.size; index++) {
    for (let band = 0; band < bands; band++) {
      const thickness = state.thickness[index * bands + band];
      const spec = state.strata.bands[band];
      weight += thickness * (spec.resistanceMin + spec.resistanceMax) / 2;
      height += thickness;
    }
  }
  return height > 0 ? weight / height : 0;
}
