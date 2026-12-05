import type { Field, Landscape, SlopeId, StrataConfig } from "../../../shared/document";
import { averageResistance, totalThickness } from "./config";
import { capSlotOf } from "./column";

export type SlopeStats = {
  slope: SlopeId;
  /** Solid volumes, aggregate per band: remaining, eroded, excavated, broken. */
  remaining: Field;
  eroded: Field;
  excavated: Field;
  broken: Field;
  /** Per-band material currently suspended as load. */
  load: Field;
  /** Per-band material that has left through the outlet. */
  carried: Field;
  /** Thickness-weighted mean hardness of what is still in place. */
  hardness: number;
  /** Current mean surface elevation over rock cells. */
  surface: number;
  capCells: number;
  hollowCells: number;
  hollowVolume: number;
  looseVolume: number;
  /** Event milestones recorded so far. */
  events: number;
  waterfalls: number;
  collapses: number;
};

export function slopeStats(state: Landscape): SlopeStats {
  const bands = state.strata.bands.length;
  const cells = state.size * state.size;
  const remaining = new Array<number>(bands).fill(0);
  const load = new Array<number>(bands).fill(0);
  const eroded = new Array<number>(bands).fill(0);
  const excavated = new Array<number>(bands).fill(0);
  const broken = new Array<number>(bands).fill(0);
  let hardnessWeight = 0;
  let hardnessHeight = 0;
  let surface = 0;
  let capCells = 0;
  let hollowCells = 0;
  let hollowVolume = 0;
  let looseVolume = 0;
  for (let index = 0; index < cells; index++) {
    for (let band = 0; band < bands; band++) {
      const slot = index * bands + band;
      const thickness = state.thickness[slot];
      remaining[band] += thickness;
      load[band] += state.load[slot];
      eroded[band] += state.eroded[slot];
      excavated[band] += state.excavated[slot];
      broken[band] += state.broken[slot];
      if (thickness > 1e-7) {
        const spec = state.strata.bands[band];
        hardnessWeight += thickness * (spec.resistanceMin + spec.resistanceMax) / 2;
        hardnessHeight += thickness;
      }
    }
    surface += state.bed[index] - state.loose[index];
    if (state.thickness[capSlotOf(state, index)] > 0.02) capCells += 1;
    if (state.void[index] > 0.03) {
      hollowCells += 1;
      hollowVolume += state.void[index];
    }
    looseVolume += state.loose[index];
  }
  const waterfalls = state.events.filter((event) => event.kind === "waterfall").length;
  const collapses = state.events.filter((event) => event.kind === "collapse").length;
  return {
    slope: state.strata.order === "hard-cap" ? "A" : "B",
    remaining,
    eroded,
    excavated,
    broken,
    load,
    carried: [...state.carried],
    hardness: hardnessHeight > 0 ? hardnessWeight / hardnessHeight : 0,
    surface: surface / cells,
    capCells,
    hollowCells,
    hollowVolume,
    looseVolume,
    events: state.events.length,
    waterfalls,
    collapses,
  };
}

/** Planned totals from the layer settings, identical for both orders. */
export function plannedVolumes(config: StrataConfig, cells: number) {
  return config.bands.map((band) => band.thickness * cells);
}

export function configSummary(config: StrataConfig) {
  return {
    total: totalThickness(config),
    hardness: averageResistance(config),
  };
}
