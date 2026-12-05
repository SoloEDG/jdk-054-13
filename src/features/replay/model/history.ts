import type { Twin } from "../../../shared/document";
import { cloneTwin } from "../../strata/model/initial";

export function appendFrame(frames: Twin[], state: Twin) {
  return [...frames, cloneTwin(state)].slice(-900);
}

export function replayFrame(frames: Twin[], index: number) {
  return frames[Math.max(0, Math.min(frames.length - 1, index))];
}
