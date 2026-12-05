import type { Field, Landscape, SlopeId, StrataEvent, Twin, Weather } from "../../../shared/document";
import { bandStrength, capSlotOf, refreshSurfaces, rockSurface } from "../model/column";
import { eventFor } from "./cut";
import { route, type Routing } from "./hydrology";
import { scanRoofs } from "./roof";

export type StepStory = { twin: Twin; events: StrataEvent[] };

/**
 * One coupled time step.  Both slopes share the rain, the basement and the
 * thickness plan, but each is weathered only against the rock genuinely open
 * on its own surface.  Rock sealed under an intact cap never erodes.
 *
 * Per slope, in order:
 *   1. route rain over the visible surface (a hanging roof sheds to its edge),
 *   2. scour the layered face wherever water drops over a lip,
 *   3. let a plunge pool sap the seam sideways under the roof,
 *   4. wash the band open at the top of every cell,
 *   5. fail roof patches whose unsupported span exceeds their limit,
 *   6. carry load and collapse debris downstream.
 */
export function stepTwin(twin: Twin, weather: Weather, dt: number): StepStory {
  const events: StrataEvent[] = [];
  const A = simulate(twin.A, "A", weather, dt, events);
  const B = simulate(twin.B, "B", weather, dt, events);
  const time = +(twin.time + dt).toFixed(3);
  return { twin: { A, B, time }, events };
}

type Working = {
  thickness: Field;
  hollow: Field;
  loose: Field;
  eroded: Field;
  broken: Field;
  notes: Field;
  /** Cells that opened their first hollow under the cap this step. */
  freshHollow: number[];
};

function simulate(state: Landscape, slope: SlopeId, weather: Weather, dt: number, events: StrataEvent[]) {
  const size = state.size;
  const cells = size * size;
  const bands = state.strata.bands.length;
  const water = route(state, weather, dt);

  const work: Working = {
    thickness: [...state.thickness],
    hollow: [...state.void],
    loose: [...state.loose],
    eroded: [...state.eroded],
    broken: [...state.broken],
    notes: [...state.notes],
    freshHollow: [],
  };

  // Event bookkeeping.  The run log reports the first incision into each
  // band and every doubling of the opened area, so it reads as milestones while
  // every replay frame still reflects the exact step.
  const incisions: number[] = [];
  let opened = 0;
  const noteIncision = (index: number, band: number) => {
    if (band < 0) return;
    const bit = 1 << band;
    if (work.notes[index] & bit) return;
    work.notes[index] |= bit;
    incisions.push(index);
    opened += 1;
  };
  const cut = (index: number, band: number, amount: number) => {
    const slot = index * bands + band;
    const take = Math.min(amount, work.thickness[slot]);
    if (take <= 1e-9) return;
    work.thickness[slot] -= take;
    work.eroded[slot] += take;
    const capSlot = capSlotOf(state, index);
    const covered = band < bands - 1 && work.thickness[capSlot] > 1e-7;
    const hadHollow = work.hollow[index] > 0.03;
    if (covered) work.hollow[index] += take;
    if (covered && !hadHollow && work.hollow[index] > 0.03) work.freshHollow.push(index);
    if (work.thickness[slot] <= 1e-9) {
      const below = topBandOf(work.thickness, index, bands);
      if (below !== band && water.accum[index] > 0.08) noteIncision(index, below + 1);
      if (band === bands - 1) {
        // The roof itself is gone: the hollow beneath it is now open air.
        work.hollow[index] = 0;
      }
    }
  };

  // ---- 2. Face scour -----------------------------------------------------
  for (const index of water.order) {
    const receiver = water.receiver[index];
    if (receiver < 0) continue;
    const drop = water.slope[index];
    if (drop < 0.03) continue;
    const power = reach(water.accum[index], drop);
    if (power <= 0) continue;
    const floor = rockSurface(state, receiver);
    const own = rockSurface(state, index);
    const span = Math.max(1e-6, own - floor);
    const top = topBandOf(work.thickness, index, bands);
    for (let band = 0; band <= top; band++) {
      const slot = index * bands + band;
      const t = work.thickness[slot];
      if (t <= 1e-7) continue;
      const bandTop = elevationOf(state, work.thickness, work.hollow, index, band, bands);
      const exposed = Math.min(bandTop, own) - Math.max(bandTop - t, floor);
      if (exposed <= 1e-7) continue;
      const share = exposed / span;
      const amount = power * dt * 0.075 * share * (1 - state.plants[index] * 0.6) / bandStrength(state, index, band);
      if (amount > 1e-7) cut(index, band, amount);
    }
  }

  // ---- 3. Plunge-pool sapping under the roof -----------------------------
  // Water falling into a channel retreats the seam sideways under the roofs
  // that flank it, so an unsupported cap span grows along the lip instead of
  // in a single column.  The hard roof above is untouched here.  Sapping starts
  // where a hollow already exists, and also from channel cells whose cap has
  // been breached, so both layer orders eventually undermine their cap.
  for (let index = 0; index < cells; index++) {
    const cap = work.thickness[capSlotOf(state, index)];
    const hollow = work.hollow[index] > 0.03;
    if (cap <= 0.02 || !hollow) continue;
    // Water only reaches a hanging roof's underside where it pours off an
    // open ledge into the hollow, so a neighbouring breach is required.
    const breached = neighbours4(index, size).some(
      (other) => work.thickness[capSlotOf(state, other)] <= 0.02,
    );
    if (!breached) continue;
    const feed = water.accum[index];
    if (feed < 0.05) continue;
    for (const other of neighbours4(index, size)) {
      if (work.thickness[capSlotOf(state, other)] <= 0.02) continue;
      const band = Math.max(0, bands - 2);
      const strength = bandStrength(state, other, band);
      const amount = feed * dt * 0.0065 / strength;
      if (amount > 1e-7) cut(other, band, amount);
    }
  }

  // ---- 4. Surface wash ---------------------------------------------------
  for (const index of water.order) {
    const top = topBandOf(work.thickness, index, bands);
    if (top < 0) continue;
    const power = reach(water.accum[index], Math.max(water.slope[index], 0.02));
    if (power <= 0) continue;
    const amount = power * dt * 0.055 * (1 - state.plants[index] * 0.6) / bandStrength(state, index, top);
    if (amount > 1e-7) cut(index, top, amount);
  }

  // A roof that weathered away during the step leaves no ghost hollow.
  for (let index = 0; index < cells; index++) {
    const capSlot = capSlotOf(state, index);
    if (work.thickness[capSlot] <= 1e-7) work.hollow[index] = 0;
  }
  // Every removal during the step feeds an equal suspended load.  This single
  // accrual keeps rock + load + debris + carried constant across the step.
  const removed = new Array<number>(cells * bands);
  const load = [...state.load];
  for (let slot = 0; slot < removed.length; slot++) {
    removed[slot] = state.thickness[slot] - work.thickness[slot];
    if (removed[slot] > 0) load[slot] += removed[slot];
  }
  let next = refreshSurfaces({
    ...state,
    thickness: work.thickness,
    void: work.hollow,
    loose: work.loose,
    eroded: work.eroded,
    broken: work.broken,
    notes: work.notes,
    load,
    flow: water.accum,
    water: water.water,
    rainIn: state.rainIn + weather.rain * dt * cells,
  });

  // ---- 5. Roof failure ---------------------------------------------------
  const roofs = scanRoofs(next, next.strata.capOverhang);
  let failed: ReturnType<typeof failRoofs> | null = null;
  if (roofs.maxSpan > next.strata.capOverhang) {
    failed = failRoofs(next, roofs);
    next = failed.state;
  }

  // ---- 6. Sediment and debris transport ---------------------------------
  next = carry(next, water, dt);

  // ---- Narrative ---------------------------------------------------------
  const time = next.time + dt;
  const firsts = { ...state.firsts };
  const milestones = { ...state.milestones };
  const pending: StrataEvent[] = [];
  const fresh: StrataEvent[] = [];
  if (opened > 0) {
    const landing = topBandOf(next.thickness, incisions[0], bands);
    const key = "wf" + landing;
    const previous = state.firsts[key] ?? 0;
    if (opened >= Math.max(1, previous * 2)) {
      fresh.push(
        eventFor(
          slope,
          "waterfall",
          incisions[0],
          landing,
          opened * 0.01,
          previous > 0
            ? `切穿${bandName(next, landing + 1)}的面积翻倍，累计 ${opened} 处跌水`
            : `水首次切穿${bandName(next, landing + 1)}，${opened} 处，跌水落到${bandName(next, landing)}`,
        ),
      );
    }
  }
  if (work.freshHollow.length > 0) {
    const previous = state.firsts.hollow ?? 0;
    const total = previous + work.freshHollow.length;
    if (previous === 0 || total >= previous * 2) {
      fresh.push(
        eventFor(
          slope,
          "waterfall",
          work.freshHollow[0],
          bands - 2,
          total * 0.01,
          `${bandName(next, bands - 1)}顶板下累计掏空 ${total} 处，跌水在悬空面出现`,
        ),
      );
    }
  }
  if (failed && failed.report) {
    const report = failed.report;
    const previous = state.firsts.collapse ?? 0;
    if (previous === 0 || report.volume >= previous * 2) {
      pending.push(
        eventFor(
          slope,
          "collapse",
          report.anchor,
          report.band,
          report.volume,
          previous === 0
            ? `支撑退到极限：悬挑 ${report.span} 格 > 允许 ${next.strata.capOverhang} 格，${report.area} 格顶板首次崩成可搬碎块`
            : `崩落量翻倍：悬挑 ${report.span} 格，本步 ${report.area} 格顶板崩落`,
        ),
      );
    }
    firsts.collapse = previous + report.volume;
  }
  const stamped = [...fresh, ...pending].map((event) => ({ ...event, time }));
  events.push(...stamped);
  for (const event of stamped) {
    if (event.kind === "waterfall" && milestones.waterfall === 0) milestones.waterfall = time;
    if (event.kind === "collapse" && milestones.collapse === 0) milestones.collapse = time;
  }
  if (opened > 0) {
    const landing = topBandOf(next.thickness, incisions[0], bands);
    firsts["wf" + landing] = Math.max(firsts["wf" + landing] ?? 0, opened);
  }
  if (work.freshHollow.length > 0) firsts.hollow = (firsts.hollow ?? 0) + work.freshHollow.length;
  return {
    ...next,
    time,
    firsts,
    milestones,
    events: [...state.events, ...stamped],
  };
}

function reach(accum: number, drop: number) {
  const unit = Math.min(1.5, accum / 2.2);
  return unit * Math.min(1, drop * 2.4);
}

function topBandOf(thickness: Field, index: number, bands: number) {
  for (let band = bands - 1; band >= 0; band--) if (thickness[index * bands + band] > 1e-9) return band;
  return -1;
}

function elevationOf(
  state: Landscape,
  thickness: Field,
  hollow: Field,
  index: number,
  band: number,
  bands: number,
) {
  let elevation = state.base[index];
  for (let b = 0; b <= band; b++) elevation += thickness[index * bands + b];
  return elevation + (band === bands - 1 ? hollow[index] : 0);
}

function neighbours4(index: number, size: number) {
  const out: number[] = [];
  const x = index % size;
  const y = Math.floor(index / size);
  if (x > 0) out.push(index - 1);
  if (x < size - 1) out.push(index + 1);
  if (y > 0) out.push(index - size);
  if (y < size - 1) out.push(index + size);
  return out;
}

/** Remove every failing roof patch at once, as movable blocks. */
function failRoofs(state: Landscape, roofs: ReturnType<typeof scanRoofs>) {
  const bands = state.strata.bands.length;
  const thickness = [...state.thickness];
  const loose = [...state.loose];
  const broken = [...state.broken];
  const hollow = [...state.void];
  let volume = 0;
  let area = 0;
  let widest = 0;
  let band = bands - 1;
  let anchor = 0;
  for (const patch of roofs.patches) {
    if (patch.span <= roofs.limit) continue;
    volume += patch.volume;
    area += patch.cells.length;
    widest = Math.max(widest, patch.span);
    band = patch.band;
    anchor = patch.anchor;
    for (const cell of patch.cells) {
      const slot = cell * bands + patch.band;
      if (thickness[slot] <= 1e-9) continue;
      broken[slot] += thickness[slot];
      loose[cell] += thickness[slot];
      thickness[slot] = 0;
      hollow[cell] = 0;
    }
  }
  const next = volume > 0
    ? refreshSurfaces({ ...state, thickness, loose, broken, void: hollow })
    : state;
  return {
    state: next,
    report: volume > 0 ? { volume, area, span: widest, band, anchor } : null,
  };
}

/**
 * Mean downstream transport of suspended load with a capacity limit.  Load is
 * stored per band so the profile and the ledger can say which layer the
 * carried material came from.  Collapse debris is entrained as the band it
 * broke off; anything leaving the outlet is booked in `carried`.
 */
function carry(state: Landscape, water: Routing, dt: number) {
  const bands = state.strata.bands.length;
  const cells = state.size * state.size;
  const loose = [...state.loose];
  const load = [...state.load];
  const carried = [...state.carried];
  const sediment = new Array<number>(cells);

  for (let index = 0; index < cells; index++) {
    if (loose[index] > 1e-7 && water.accum[index] > 0.004) {
      const take = Math.min(loose[index], water.accum[index] * dt * 0.035);
      loose[index] -= take;
      // Debris entered the loose pool as the roof band it broke from.
      load[index * bands + (bands - 1)] += take;
    }
  }

  for (const index of water.order) {
    const receiver = water.receiver[index];
    const capacity =
      water.accum[index] * Math.min(1, water.slope[index] * 2.4) * dt * 1.1;
    const base = index * bands;
    const out = receiver < 0;
    let total = 0;
    for (let band = 0; band < bands; band++) total += load[base + band];
    sediment[index] = total;
    if (total <= 1e-9) continue;
    const keep = Math.min(total, capacity);
    const movable = total - keep;
    const scale = movable / total;
    for (let band = 0; band < bands; band++) {
      const part = load[base + band];
      const moved = part * scale;
      load[base + band] = part - moved;
      if (out) carried[band] += moved;
      else load[receiver * bands + band] += moved;
    }
  }
  // Refresh the display total from the composition.
  for (let index = 0; index < cells; index++) {
    let total = 0;
    for (let band = 0; band < bands; band++) total += load[index * bands + band];
    sediment[index] = total;
  }
  return { ...state, sediment, load, loose, carried };
}

export function bandName(state: Landscape, band: number) {
  if (band < 0) return "基岩";
  const spec = state.strata.bands[band];
  return `${spec.role}${spec.kind === "soft" ? "软岩" : "硬岩"}`;
}
