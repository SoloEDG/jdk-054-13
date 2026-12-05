import type { Field, Landscape, StrataEvent } from "../../../shared/document";
import { capSlotOf, refreshSurfaces, rockSurface } from "../model/column";
import { bandStrength } from "../model/column";

export type CutOutcome = {
  state: Landscape;
  taken: number;
  byBand: Field;
  bandBefore: number;
  bandAfter: number;
  /** The cut consumed the last rock of a band and opened the one below. */
  brokeThrough: boolean;
  /** A cut below the cap deepened the hollow while the cap still hangs. */
  underCap: boolean;
};

/**
 * Take thickness from one band at one cell and keep the books straight.  Rock
 * removed from under a hanging cap becomes hollow, not a lower surface: the
 * roof stays where it is.  Once the cap itself is gone the hollow is real
 * open air and is reconciled by the caller.
 */
export function cutBand(
  state: Landscape,
  index: number,
  band: number,
  amount: number,
  ledger: "eroded" | "excavated",
): CutOutcome {
  const bands = state.strata.bands.length;
  const slot = index * bands + band;
  const bandBefore = topBandIndex(state.thickness, index, bands);
  const take = Math.min(Math.max(0, amount), state.thickness[slot]);
  const thickness = [...state.thickness];
  const hollow = [...state.void];
  const record = [...(ledger === "eroded" ? state.eroded : state.excavated)];
  thickness[slot] -= take;
  record[slot] += take;
  const capSlot = capSlotOf(state, index);
  const covered = band < bands - 1 && thickness[capSlot] > 1e-7;
  if (covered && take > 0) hollow[index] += take;
  if (band === bands - 1 && thickness[slot] <= 1e-7) hollow[index] = 0;
  const next = refreshSurfaces({
    ...state,
    thickness,
    void: hollow,
    [ledger]: record,
  } as Landscape);
  const bandAfter = topBandIndex(next.thickness, index, bands);
  return {
    state: next,
    taken: take,
    byBand: byBandOf(bands, band, take),
    bandBefore,
    bandAfter,
    brokeThrough: bandAfter !== bandBefore,
    underCap: covered && hollow[index] > 0.02,
  };
}

function byBandOf(bands: number, band: number, take: number) {
  const byBand = new Array<number>(bands).fill(0);
  byBand[band] = take;
  return byBand;
}

export function topBandIndex(thickness: Field, index: number, bands: number) {
  for (let band = bands - 1; band >= 0; band--) {
    if (thickness[index * bands + band] > 1e-9) return band;
  }
  return -1;
}

/**
 * Brush excavation.
 *
 *  - `surface`: dig only the band open at the surface, exactly what a spade
 *    could reach.
 *  - `seam`: aim under the roof.  If a cap bridges the cell the brush enters
 *    the band beneath it and grows the hollow, leaving the cap in place; if no
 *    cap is there it simply follows the exposed band downward.
 *
 * Returns the amount actually taken, split by band, so the UI can show a
 * definite volume change per stroke.
 */
export function excavate(
  state: Landscape,
  index: number,
  amount: number,
  mode: "surface" | "seam" = "surface",
  radius = 0,
) {
  const bands = state.strata.bands.length;
  const thickness = [...state.thickness];
  const hollow = [...state.void];
  const record = [...state.excavated];
  const bandBefore = topBandIndex(thickness, index, bands);
  const byBand = new Array<number>(bands).fill(0);
  const capSlot = capSlotOf(state, index);
  const capped = thickness[capSlot] > 1e-7;
  let depth: number;
  if (mode === "seam" && capped) {
    depth = topBandIndex(thickness, index, bands) - 1;
  } else {
    depth = topBandIndex(thickness, index, bands);
  }
  let remaining = amount;
  while (remaining > 1e-9 && depth >= 0) {
    const slot = index * bands + depth;
    const covered = depth < bands - 1 && thickness[capSlot] > 1e-7;
    const take = Math.min(thickness[slot], remaining);
    thickness[slot] -= take;
    record[slot] += take;
    byBand[depth] += take;
    remaining -= take;
    if (covered && mode === "seam") hollow[index] += take;
    else if (covered && depth < bands - 1) hollow[index] -= Math.min(hollow[index], take);
    if (thickness[slot] <= 1e-9) depth -= 1;
    else break;
  }
  if (thickness[capSlot] <= 1e-7) hollow[index] = 0;
  if (radius > 0) applyRadius(state, index, radius, thickness, hollow, record, mode);
  hollow[index] = Math.max(0, hollow[index]);
  const next = refreshSurfaces({
    ...state,
    thickness,
    void: hollow,
    excavated: record,
    // Spoil from the brush is real, movable material: it piles up as load at
    // the cell so the solid ledger keeps closing after an excavation stroke.
    load: radius > 0 ? bookSpread(state, record) : bookSpoil(state, index, byBand),
  });
  return {
    state: next,
    taken: amount - remaining,
    byBand,
    bandBefore,
    bandAfter: topBandIndex(next.thickness, index, bands),
    brokeThrough: topBandIndex(next.thickness, index, bands) !== bandBefore,
    underCap: next.thickness[capSlot] > 1e-7 && next.void[index] > 0.02,
  };
}

function bookSpoil(state: Landscape, index: number, byBand: Field) {
  const bands = state.strata.bands.length;
  const load = [...state.load];
  for (let band = 0; band < bands; band++) load[index * bands + band] += byBand[band];
  return load;
}

/**
 * Spoil for a brush stroke.  The excavated ledger difference already covers
 * both the centre cell and the disc it spread over, so the total delta is the
 * spoil that piles up as movable load.
 */
function bookSpread(state: Landscape, record: Field) {
  const load = [...state.load];
  for (let slot = 0; slot < record.length; slot++) {
    const delta = record[slot] - state.excavated[slot];
    if (delta > 1e-9) load[slot] += delta;
  }
  return load;
}

/**
 * Spread one brush stroke over the disc under the pointer.  Each cell loses
 * thickness from the same target band as the centre cell, so a single stroke
 * has a definite, reportable volume change instead of an opaque local edit.
 */
function applyRadius(
  state: Landscape,
  index: number,
  radius: number,
  thickness: Field,
  hollow: Field,
  record: Field,
  mode: "surface" | "seam",
) {
  const bands = state.strata.bands.length;
  const size = state.size;
  const cx = index % size;
  const cy = Math.floor(index / size);
  const centreBand =
    mode === "seam" && thickness[index * bands + bands - 1] > 1e-7
      ? bands - 2
      : topBandIndex(state.thickness, index, bands);
  if (centreBand < 0) return;
  for (let y = Math.max(0, cy - radius); y <= Math.min(size - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(size - 1, cx + radius); x++) {
      const distance = Math.hypot(x - cx, y - cy);
      if (distance > radius) continue;
      const falloff = 1 - distance / (radius + 0.001);
      const cell = y * size + x;
      if (cell === index) continue;
      let band = Math.min(centreBand, topBandIndex(thickness, cell, bands));
      while (band >= 0 && thickness[cell * bands + band] <= 1e-9) band -= 1;
      if (band < 0) continue;
      const slot = cell * bands + band;
      const take = Math.min(thickness[slot], 0.06 * falloff);
      if (take <= 1e-9) continue;
      thickness[slot] -= take;
      record[slot] += take;
      const covered = band < bands - 1 && thickness[cell * bands + bands - 1] > 1e-7;
      if (covered && mode === "seam") hollow[cell] += take;
    }
  }
}

/** Strength of a band at a cell. */
export function strengthAt(state: Landscape, index: number, band: number) {
  return bandStrength(state, index, band);
}

/** Rock surface elevation, excluding debris. */
export function rockTop(state: Landscape, index: number) {
  return rockSurface(state, index);
}

let nextEventId = 0;

export function eventFor(
  slope: "A" | "B",
  kind: StrataEvent["kind"],
  cell: number,
  band: number,
  volume: number,
  detail: string,
): StrataEvent {
  return { id: nextEventId++, time: 0, kind, slope, cell, band, volume, detail };
}

export function resetEventIds() {
  nextEventId = 0;
}
