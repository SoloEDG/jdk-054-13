import type { StrataSettings, Twin } from "../../../shared/document";
import { configFor } from "./config";
import { basement, buildColumns, makeLandscape } from "./column";

/**
 * The twin run: one shared basement and one shared thickness plan, built
 * twice with inverted layer orders.  A keeps a hard roof over a soft seam;
 * B puts a soft roof over a hard seam.  Surface heights and the
 * thickness-weighted mean hardness therefore match cell for cell.
 */
export function buildTwin(settings: StrataSettings, size = 64, seed = 0): Twin {
  const base = basement(size);
  const columns = {
    A: buildColumns(size, base, configFor("hard-cap", settings), seed),
    B: buildColumns(size, base, configFor("soft-cap", settings), seed),
  };
  return {
    A: makeLandscape(columns.A),
    B: makeLandscape(columns.B),
    time: 0,
  };
}

export function cloneTwin(twin: Twin): Twin {
  return { A: cloneTwinSlope(twin.A), B: cloneTwinSlope(twin.B), time: twin.time };
}

function cloneTwinSlope(state: Twin["A"]): Twin["A"] {
  return {
    ...state,
    base: [...state.base],
    thickness: [...state.thickness],
    original: [...state.original],
    top: [...state.top],
    void: [...state.void],
    loose: [...state.loose],
    bed: [...state.bed],
    eroded: [...state.eroded],
    excavated: [...state.excavated],
    added: [...state.added],
    broken: [...state.broken],
    exposed: [...state.exposed],
    notes: [...state.notes],
    hollowBefore: [...state.hollowBefore],
    firsts: { ...state.firsts },
    milestones: { ...state.milestones },
    events: state.events.map((event) => ({ ...event })),
    strata: {
      ...state.strata,
      bands: state.strata.bands.map((band) => ({ ...band })),
    },
    water: [...state.water],
    sediment: [...state.sediment],
    load: [...state.load],
    carried: [...state.carried],
    plants: [...state.plants],
    flow: [...state.flow],
  };
}
