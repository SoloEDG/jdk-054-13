import type { Field, Landscape, SlopeId, Twin } from "../../../shared/document";
import { slopeStats } from "../../strata/model/stats";

export type SolidLedger = {
  slope: SlopeId;
  bands: number;
  /** Nominal solid volume of a full slope, by band. */
  planned: Field;
  /** Solids still in place: rock + loose debris + suspended load, by band. */
  stored: Field;
  /** Solids that have left through the outlet, by band. */
  carried: Field;
  /** Rock taken out of its bed so far (erosion + excavation + collapse). */
  removed: Field;
  /** The same removal, split by process, for the ledger table. */
  sources: { eroded: Field; excavated: Field; broken: Field };
  /** planned - stored - carried; should stay at round-off. */
  residual: Field;
  totalResidual: number;
};

/**
 * Per-layer solid budget.  A collapsed block is moved, never destroyed, so
 * in-place rock + debris + suspended load + carried material always equals the
 * original volume band by band.  Debris is attributed to the band it broke
 * from (the cap), so no layer is invented by the transport.
 */
export function solidLedger(state: Landscape): SolidLedger {
  const bands = state.strata.bands.length;
  const stats = slopeStats(state);
  const planned = new Array<number>(bands).fill(0);
  const stored = new Array<number>(bands).fill(0);
  for (let band = 0; band < bands; band++) {
    // Compare against the actual built column, not the nominal setting: the
    // per-cell thickness scatter is the true starting inventory.
    planned[band] = 0;
    stored[band] = stats.remaining[band] + stats.load[band];
  }
  for (let index = 0; index < state.size * state.size; index++) {
    for (let band = 0; band < bands; band++) {
      planned[band] += state.original[index * bands + band];
    }
  }
  stored[bands - 1] += stats.looseVolume;
  const residual = planned.map(
    (value, band) => value - stored[band] - stats.carried[band],
  );
  return {
    slope: stats.slope,
    bands,
    planned,
    stored,
    carried: [...stats.carried],
    removed: stats.eroded.map((value, band) => value + stats.excavated[band] + stats.broken[band]),
    sources: {
      eroded: [...stats.eroded],
      excavated: [...stats.excavated],
      broken: [...stats.broken],
    },
    residual,
    totalResidual: residual.reduce((sum, value) => sum + value, 0),
  };
}

export function twinLedgers(twin: Twin) {
  return { A: solidLedger(twin.A), B: solidLedger(twin.B) };
}
