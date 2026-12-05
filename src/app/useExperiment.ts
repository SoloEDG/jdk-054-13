import { useEffect, useRef, useState } from "react";
import type {
  Brush,
  DigMode,
  Experiment,
  SlopeId,
  StrataSettings,
  Twin,
  Weather,
} from "../shared/document";
import { DEFAULT_SETTINGS, buildTwin, excavate, resetEventIds, stepTwin } from "../features/strata";
import { cloneTwin } from "../features/strata/model/initial";
import { sculpt } from "../features/terrain";

const HOURS_PER_STEP = 0.4;

export type Painting = {
  slope: SlopeId;
  cell: number;
  radius: number;
  tool: Brush;
  mode: DigMode;
};

export function useExperiment() {
  const [settings, setSettingsState] = useState<StrataSettings>(DEFAULT_SETTINGS);
  const [initial, setInitial] = useState<Twin>(() => {
    resetEventIds();
    return buildTwin(DEFAULT_SETTINGS);
  });
  const [frames, setFrames] = useState<Twin[]>(() => [cloneTwin(initial)]);
  const [cursor, setCursor] = useState(0);
  const [running, setRunning] = useState(false);
  const [weather, setWeather] = useState<Weather>({ rain: 0.065, evaporation: 0.002 });
  const [saved, setSaved] = useState<Experiment>();
  const [savedAt, setSavedAt] = useState(0);
  const [load, setLoad] = useState<number>(0);
  const current = useRef(frames[0]);
  const weatherRef = useRef(weather);
  weatherRef.current = weather;

  function step() {
    const story = stepTwin(current.current, weatherRef.current, HOURS_PER_STEP);
    current.current = story.twin;
    setFrames((previous) => {
      const updated = [...previous, cloneTwin(story.twin)].slice(-900);
      setCursor(updated.length - 1);
      return updated;
    });
  }

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(step, 55);
    return () => clearInterval(timer);
  }, [running]);

  function reset(base = initial) {
    setRunning(false);
    current.current = cloneTwin(base);
    setFrames([cloneTwin(base)]);
    setCursor(0);
  }

  function rebuild(nextSettings = settings) {
    resetEventIds();
    const twin = buildTwin(nextSettings);
    setInitial(twin);
    reset(twin);
  }

  /** Brush stroke on one slope: reshape the surface or dig into the seam. */
  function paint(where: Painting) {
    if (running) return;
    const twin = current.current;
    const slope = twin[where.slope];
    const edited = sculpt(
      slope,
      where.cell % slope.size,
      Math.floor(where.cell / slope.size),
      where.radius,
      0.22,
      where.tool,
    );
    const next = { ...twin, [where.slope]: edited } as Twin;
    current.current = next;
    if (next.time === 0) {
      setInitial(cloneTwin(next));
      setFrames([cloneTwin(next)]);
      setCursor(0);
    } else {
      // Editing a finished run branches from the frame currently shown:
      // earlier history stays untouched, and the edited frame becomes the tip.
      const tip = cursor;
      setFrames((previous) => [...previous.slice(0, tip + 1), cloneTwin(next)]);
      setCursor(tip + 1);
    }
  }

  /** Direct excavation for the dig tool, including biting the seam under a cap. */
  function dig(where: Painting) {
    if (running) return null;
    const twin = current.current;
    const slope = twin[where.slope];
    const cell = where.cell;
    const amount = 0.16;
    const result = excavate(slope, cell, amount, where.mode, where.radius);
    const next = { ...twin, [where.slope]: result.state } as Twin;
    current.current = next;
    if (next.time === 0) {
      setInitial(cloneTwin(next));
      setFrames([cloneTwin(next)]);
      setCursor(0);
    } else {
      const tip = cursor;
      setFrames((previous) => [...previous.slice(0, tip + 1), cloneTwin(next)]);
      setCursor(tip + 1);
    }
    return { byBand: result.byBand, taken: result.taken };
  }

  return {
    settings,
    initial,
    frames,
    cursor,
    running,
    weather,
    saved,
    savedAt,
    load,
    state: frames[Math.max(0, Math.min(frames.length - 1, cursor))],
    setWeather,
    setSettings: (next: StrataSettings) => {
      setSettingsState(next);
      rebuild(next);
    },
    toggle: () => setRunning((value) => !value),
    step,
    paint,
    dig,
    seek: (index: number) => {
      setRunning(false);
      setCursor(index);
    },
    /** Bring a retained run back into the live view without losing its history. */
    recall: () => {
      if (!saved) return;
      setRunning(false);
      setSettingsState(saved.settings);
      setInitial(cloneTwin(saved.initial));
      setFrames(saved.frames.map(cloneTwin));
      setCursor(saved.frames.length - 1);
      setSavedAt(saved.frames.length - 1);
      current.current = cloneTwin(saved.frames[saved.frames.length - 1]);
      setLoad((value) => value + 1);
    },
    reset: () => reset(),
    fresh: () => {
      setRunning(false);
      rebuild();
    },
    save: () => {
      setSaved({
        name: "双坡对照实验",
        initial: cloneTwin(initial),
        frames: frames.map(cloneTwin),
        weather: { ...weather },
        settings: { ...settings },
      });
      setSavedAt(frames.length - 1);
    },
  };
}

export { HOURS_PER_STEP };
