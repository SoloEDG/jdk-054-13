import type { Field, Landscape } from "../../../shared/document";
import { hash, noise, resistanceAt } from "./config";

export type Columns = {
  size: number;
  base: Field;
  /** thickness[role][cell], roles ordered base -> seam -> cap. */
  thickness: Field[];
  strata: Landscape["strata"];
};

/**
 * Same basement and same per-cell thickness for both layer orders.  The
 * wobble is keyed by role (base/seam/cap) instead of by rock kind, so both
 * slopes plan identical boundaries even where colours and strengths differ.
 */
export function buildColumns(
  size: number,
  basement: Field,
  strata: Landscape["strata"],
  seed = 0,
): Columns {
  const thickness = strata.bands.map(() => new Array<number>(size * size).fill(0));
  // One common under/over factor per column: every role in that column
  // stretches by the same amount, so base + cap exactly equals the seam
  // thickness and the twin orders keep identical mass and mean hardness.
  const factor = new Array<number>(size * size);
  for (let index = 0; index < size * size; index++) {
    const x = index % size;
    const y = Math.floor(index / size);
    const wobble =
      0.05 * Math.sin(x * 0.24 + y * 0.07 + hash("strata") + seed) +
      0.035 * Math.sin(y * 0.33 - seed * 0.29);
    const scatter = (noise(index * 17 + seed) - 0.5) * 0.02;
    factor[index] = 1 + wobble + scatter;
  }
  strata.bands.forEach((band, role) => {
    for (let index = 0; index < size * size; index++) {
      thickness[role][index] = band.thickness * factor[index];
    }
  });
  return { size, base: [...basement], thickness, strata };
}

export function makeLandscape(columns: Columns): Landscape {
  const { size, base, thickness, strata } = columns;
  const bandCount = strata.bands.length;
  const cells = size * size;
  const stack = new Array<number>(cells * bandCount).fill(0);
  for (let index = 0; index < cells; index++) {
    for (let role = 0; role < bandCount; role++) {
      stack[index * bandCount + role] = thickness[role][index];
    }
  }
  return refreshSurfaces({
    size,
    base: [...base],
    thickness: stack,
    original: [...stack],
    top: new Array<number>(cells * bandCount),
    void: new Array<number>(cells).fill(0),
    loose: new Array<number>(cells).fill(0),
    bed: new Array<number>(cells),
    eroded: new Array<number>(cells * bandCount).fill(0),
    excavated: new Array<number>(cells * bandCount).fill(0),
    added: new Array<number>(cells * bandCount).fill(0),
    broken: new Array<number>(cells * bandCount).fill(0),
    exposed: new Array<number>(cells).fill(bandCount - 1),
    notes: new Array<number>(cells).fill(0),
    hollowBefore: new Array<number>(cells).fill(0),
    firsts: {},
    milestones: { waterfall: 0, collapse: 0 },
    strata,
    events: [],
    water: new Array<number>(cells).fill(0),
    sediment: new Array<number>(cells).fill(0),
    load: new Array<number>(cells * bandCount).fill(0),
    carried: new Array<number>(bandCount).fill(0),
    plants: new Array<number>(cells).fill(0),
    flow: new Array<number>(cells).fill(0),
    time: 0,
    rainIn: 0,
    outWater: 0,
    outSediment: 0,
  });
}

/** Cap thickness at a cell. */
export function capSlotOf(state: Landscape, index: number) {
  return index * state.strata.bands.length + state.strata.bands.length - 1;
}

/**
 * Absolute top of every band.  A hollow under the cap lifts the cap only;
 * deeper boundaries keep the elevation of the rock that is left.  The
 * surface is basement + remaining rock + hollow + debris, exactly the mass
 * that remains.
 */
export function refreshSurfaces(state: Landscape): Landscape {
  const bandCount = state.strata.bands.length;
  const cells = state.size * state.size;
  const top = new Array<number>(cells * bandCount);
  const bed = new Array<number>(cells);
  for (let index = 0; index < cells; index++) {
    let elevation = state.base[index];
    for (let band = 0; band < bandCount; band++) {
      const slot = index * bandCount + band;
      elevation += state.thickness[slot];
      top[slot] = elevation + (band === bandCount - 1 ? state.void[index] : 0);
    }
    bed[index] = elevation + state.void[index] + state.loose[index];
  }
  return { ...state, top, bed };
}

/** Highest band still present at a cell; -1 when the basement is bare. */
export function topBand(state: Landscape, index: number) {
  const bandCount = state.strata.bands.length;
  for (let band = bandCount - 1; band >= 0; band--) {
    if (state.thickness[index * bandCount + band] > 1e-7) return band;
  }
  return -1;
}

/** Rock surface of a cell, excluding movable debris. */
export function rockSurface(state: Landscape, index: number) {
  return state.bed[index] - state.loose[index];
}

export function stackHeight(state: Landscape, index: number) {
  const bandCount = state.strata.bands.length;
  let height = 0;
  for (let band = 0; band < bandCount; band++) height += state.thickness[index * bandCount + band];
  return height;
}

/** Strength of a specific band at a cell (kind-keyed noise, so twins match). */
export function bandStrength(state: Landscape, index: number, band: number) {
  return resistanceAt(state.strata, index, band);
}

/** Thickness weighted hardness of the remaining column, used by the HUD. */
export function columnStrength(state: Landscape, index: number) {
  const bandCount = state.strata.bands.length;
  let strength = 0;
  let height = 0;
  for (let band = 0; band < bandCount; band++) {
    const slot = index * bandCount + band;
    const residual = state.thickness[slot];
    if (residual <= 1e-7) continue;
    strength += residual * resistanceAt(state.strata, index, band);
    height += residual;
  }
  return height > 0 ? strength / height : 0;
}

/** Basement relief shared by both slopes.  y = 0 is upstream, y = size is the outlet. */
export function basement(size: number) {
  return Array.from({ length: size * size }, (_, index) => {
    const x = (index % size) / size;
    const y = Math.floor(index / size) / size;
    const valley = 3.6 * (1 - y);
    const ridge = 3.2 * Math.exp(-Math.pow((x - 0.3 - 0.07 * Math.sin(y * 6.3)) / 0.2, 2));
    const hill = 2.1 * Math.exp(-((x - 0.73) ** 2 + (y - 0.3) ** 2) / 0.05);
    return 0.35 + valley + ridge + hill + 0.09 * Math.sin(x * 59 + y * 27);
  });
}

export function cloneLandscape(state: Landscape): Landscape {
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
