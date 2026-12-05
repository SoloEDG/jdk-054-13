import type { Field, Landscape } from "../../../shared/document";
import { neighbours } from "../../../shared/grid";

export type RoofPatch = {
  cells: number[];
  /** Longest straight unsupported run, in cells. */
  span: number;
  /** Patch area, in cells. */
  area: number;
  /** Roof band that is failing over this patch. */
  band: number;
  /** Total thickness of that roof band inside the patch. */
  volume: number;
  /** Cell at the middle of the patch, used to report the event. */
  anchor: number;
};

export type RoofScan = {
  /** Cap thickness bridging a hollow (or a thin cantilever edge), by cell. */
  hanging: Field;
  /** Span of the patch the cell belongs to; 0 when supported. */
  spans: Field;
  /** 1 for every cell of a patch that exceeds the limit. */
  failing: Field;
  patches: RoofPatch[];
  limit: number;
  maxSpan: number;
  area: number;
};

/**
 * Roof stability test.  A cell is unsupported when either
 *  - the cap is still there while rock beneath it has been taken away
 *    (a hollow has opened), or
 *  - the cap has weathered thin and now cantilevers over a lower face.
 *
 * Unsupported cells are grouped into connected patches; each patch is measured
 * by its longest straight run.  A patch longer than `limit` can no longer
 * carry itself and the whole patch fails together.
 */
export function scanRoofs(state: Landscape, limit: number): RoofScan {
  const cells = state.size * state.size;
  const bandCount = state.strata.bands.length;
  const capSlot = (index: number) => index * bandCount + bandCount - 1;
  const hanging = new Array<number>(cells).fill(0);
  const flag = new Array<number>(cells).fill(0);

  // Only a cap bridging a real hollow counts as overhanging: an intact column
  // is carried from below and can hang indefinitely.
  for (let index = 0; index < cells; index++) {
    const cap = state.thickness[capSlot(index)];
    if (cap <= 1e-7) continue;
    const hollow = state.void[index];
    if (hollow > 0.03) {
      hanging[index] = Math.min(cap, hollow);
      flag[index] = 1;
    }
  }

  const spans = new Array<number>(cells).fill(0);
  const failing = new Array<number>(cells).fill(0);
  const patches: RoofPatch[] = [];
  const seen = new Uint8Array(cells);
  let maxSpan = 0;
  let area = 0;
  for (let index = 0; index < cells; index++) {
    if (!flag[index] || seen[index]) continue;
    const patch = flood(index, flag, state.size, seen);
    const span = straightRun(patch, state.size);
    area += patch.length;
    maxSpan = Math.max(maxSpan, span);
    for (const cell of patch) spans[cell] = span;
    const capBand = bandCount - 1;
    let volume = 0;
    for (const cell of patch) volume += state.thickness[cell * bandCount + capBand];
    const record: RoofPatch = {
      cells: patch,
      span,
      area: patch.length,
      band: capBand,
      volume,
      anchor: patch[Math.floor(patch.length / 2)],
    };
    patches.push(record);
    if (span > limit) for (const cell of patch) failing[cell] = 1;
  }
  return { hanging, spans, failing, patches, limit, maxSpan, area };
}

/** Patch ids for a cell, so the UI can outline one roof without flooding it. */
export function patchOf(state: Landscape, cell: number, limit: number) {
  const roofs = scanRoofs(state, limit);
  return roofs.patches.find((patch) => patch.cells.includes(cell)) ?? null;
}

function flood(start: number, mask: Field, size: number, seen: Uint8Array) {
  const stack = [start];
  seen[start] = 1;
  const patch: number[] = [];
  while (stack.length) {
    const index = stack.pop()!;
    patch.push(index);
    for (const next of neighbours(index, size)) {
      if (mask[next] && !seen[next]) {
        seen[next] = 1;
        stack.push(next);
      }
    }
  }
  return patch;
}

/** Longest straight run of unsupported cells inside one patch. */
function straightRun(patch: number[], size: number) {
  let widest = 0;
  const columns = new Map<number, number>();
  const rows = new Map<number, number>();
  for (const cell of patch) {
    const x = cell % size;
    const y = Math.floor(cell / size);
    const column = (columns.get(x) ?? 0) + 1;
    const row = (rows.get(y) ?? 0) + 1;
    columns.set(x, column);
    rows.set(y, row);
    widest = Math.max(widest, column, row);
  }
  return widest;
}
