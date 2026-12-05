import type { Experiment, StrataEvent } from "../../../shared/document";

/**
 * Download the run.  The payload keeps each slope's full layer stack
 * (order, bands, per-cell thickness and true boundaries), so replaying or
 * re-importing the file never loses the sequence and never re-attributes
 * buried rock as surface material.
 */
export function exportRun(run: Experiment) {
  const payload = {
    version: 2,
    name: run.name,
    weather: run.weather,
    settings: run.settings,
    initial: describe(run.initial),
    frames: run.frames.map(describe),
    events: [...run.frames[run.frames.length - 1].A.events, ...run.frames[run.frames.length - 1].B.events],
  };
  download(JSON.stringify(payload), "strata-twin.json");
}

function describe(twin: Experiment["initial"]) {
  return {
    time: twin.time,
    A: slope(twin.A),
    B: slope(twin.B),
  };
}

function slope(state: Experiment["initial"]["A"]) {
  return {
    order: state.strata.order,
    bands: state.strata.bands.map((band) => ({
      id: band.id,
      role: band.role,
      kind: band.kind,
      thickness: band.thickness,
      strength: [band.resistanceMin, band.resistanceMax],
    })),
    size: state.size,
    thickness: round(state.thickness),
    top: round(state.top),
    void: round(state.void),
    loose: round(state.loose),
    load: round(state.load),
    carried: round(state.carried),
    events: state.events.map(eventJson),
  };
}

function eventJson(event: StrataEvent) {
  return { ...event };
}

function round(values: number[]) {
  return values.map((value) => +value.toFixed(4));
}

function download(text: string, name: string) {
  const blob = new Blob([text], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
