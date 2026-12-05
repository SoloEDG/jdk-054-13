import { useEffect, useRef } from "react";
import type { Brush, DigMode, Landscape, SlopeId, ViewMode } from "../../../shared/document";
import { drawStrata } from "../lib/drawStrata";

export type Stroke = {
  slope: SlopeId;
  cell: number;
  radius: number;
  tool: Brush;
  mode: DigMode;
};

/**
 * One slope canvas.  Pointer down picks a cell for the inspector and, when a
 * stroke handler is supplied, starts a brush stroke; dragging keeps stroking
 * so a whole hollow can be dug in one gesture.  Editing is only offered while
 * the run sits at its latest frame.
 */
export function StrataCanvas({
  state,
  view,
  seed,
  inspect,
  slope = "A",
  stroke,
  brush,
  onStroke,
  label,
}: {
  state: Landscape;
  view: ViewMode;
  seed: number;
  inspect: number | null;
  slope?: SlopeId;
  stroke?: Omit<Stroke, "cell" | "slope">;
  brush?: { cell: number; radius: number } | null;
  onStroke?: (stroke: Stroke) => void;
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lastCell = useRef(-1);
  useEffect(() => {
    drawStrata(ref.current!, state, view, seed, inspect, brush);
  }, [state, view, seed, inspect, brush]);

  const emit = (clientX: number, clientY: number) => {
    const cell = locate(ref.current!, state.size, clientX, clientY);
    if (cell < 0 || !stroke || !onStroke) return;
    const last = lastCell.current;
    if (last === cell) return; // one hit per cell, even while dragging
    lastCell.current = cell;
    onStroke({ ...stroke, slope, cell });
  };

  return (
    <canvas
      ref={ref}
      aria-label={label}
      className={stroke ? "paintable" : ""}
      onPointerDown={(event) => {
        if (!stroke) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        lastCell.current = -1;
        emit(event.clientX, event.clientY);
      }}
      onPointerUp={() => {
        lastCell.current = -1;
      }}
      onPointerMove={(event) => {
        if (!event.buttons || !stroke) return;
        emit(event.clientX, event.clientY);
      }}
    />
  );
}

export function locate(
  canvas: HTMLCanvasElement,
  size: number,
  clientX: number,
  clientY: number,
) {
  const box = canvas.getBoundingClientRect();
  const x = Math.floor(((clientX - box.left) / box.width) * size);
  const y = Math.floor(((clientY - box.top) / box.height) * size);
  if (x < 0 || y < 0 || x >= size || y >= size) return -1;
  return y * size + x;
}
