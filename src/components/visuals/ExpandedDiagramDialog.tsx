import {LessonIllustration} from "../study-plans/lessons/LessonIllustration";
import { useEffect, useRef, useState } from "react";
import type { VisualArtifactV2 } from "../../lib/visuals/types";

type Point = { x: number; y: number };
type View = Point & { zoom: number };
const initialView: View = { x: 0, y: 0, zoom: 1 };
const boundZoom = (zoom: number) => Math.min(4, Math.max(0.25, zoom));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function zoomAround(view: View, zoom: number, from: Point, to = from): View {
  const bounded = boundZoom(zoom);
  const ratio = bounded / view.zoom;
  return { zoom: bounded, x: to.x - (from.x - view.x) * ratio, y: to.y - (from.y - view.y) * ratio };
}

function relativeToCanvas(point: Point, canvas: HTMLDivElement): Point {
  const rect = canvas.getBoundingClientRect();
  return { x: point.x - rect.left - rect.width / 2, y: point.y - rect.top - rect.height / 2 };
}

function outsideDialog(dialog: HTMLDialogElement, x: number, y: number): boolean {
  const rect = dialog.getBoundingClientRect();
  return x < rect.left || x > rect.right || y < rect.top || y > rect.bottom;
}

interface ExpandedDiagramDialogProps {
  artifact: VisualArtifactV2;
  open: boolean;
  onClose: () => void;
  onExportSvg: () => void;
  onExportPng: () => void;
}

export function ExpandedDiagramDialog({
  artifact,
  open,
  onClose,
  onExportSvg,
  onExportPng,
}: ExpandedDiagramDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(initialView);
  const pointers = useRef(new Map<number, Point>());
  const pressedBackdrop = useRef(false);
  const stepZoom = (delta: number) => setView((current) => ({ ...current, zoom: boundZoom(current.zoom + delta) }));
  const [selectedRevision, setSelectedRevision] = useState<number>(
    artifact.revisions[artifact.revisions.length - 1]?.revision ?? 1
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      pointers.current.clear();
      pressedBackdrop.current = false;
      setView(initialView);
      setSelectedRevision(artifact.revisions[artifact.revisions.length - 1]?.revision ?? 1);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, artifact.revisions]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!open || !canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (!event.deltaY) return;
      const anchor = relativeToCanvas({ x: event.clientX, y: event.clientY }, canvas);
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1);
      const multiplier = Math.exp(-Math.max(-120, Math.min(120, pixels)) * 0.003);
      setView((current) => zoomAround(current, current.zoom * multiplier, anchor));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [open]);

  const activeRevision =
    artifact.revisions.find((r) => r.revision === selectedRevision) ??
    artifact.revisions[artifact.revisions.length - 1];
  const latest=activeRevision===artifact.revisions.at(-1);
  const svgToShow = latest?artifact.sanitizedSvg:activeRevision?.sanitizedSvg??artifact.sanitizedSvg;
  const payload=activeRevision?.payload??artifact.payload;

  return (
    <dialog
      ref={dialogRef}
      className="uv-dialog"
      aria-label={payload.kind==="specialized"?"Expanded diagram":artifact.title || "Expanded diagram"}
      onClose={onClose}
      onPointerDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget
          && outsideDialog(event.currentTarget, event.clientX, event.clientY);
      }}
      onClick={(event) => {
        if (pressedBackdrop.current && event.target === event.currentTarget
          && outsideDialog(event.currentTarget, event.clientX, event.clientY)) onClose();
        pressedBackdrop.current = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "+" || e.key === "=") stepZoom(0.25);
        else if (e.key === "-") stepZoom(-0.25);
        else if (e.key === "0") setView(initialView);
      }}
    >
      <header className="uv-dialog-header">
        <div className="uv-title-group">
          <strong className="uv-title">{artifact.title}</strong>
          {artifact.revisions.length > 1 && (
            <label className="text-xs flex items-center gap-1">
              <span>Revision</span>
              <select
                aria-label="Diagram revision"
                value={selectedRevision}
                onChange={(e) => setSelectedRevision(Number(e.target.value))}
                className="uv-btn"
              >
                {artifact.revisions.map((rev) => (
                  <option key={rev.revision} value={rev.revision}>
                    v{rev.revision} — {rev.summary}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="uv-actions">
          <button
            type="button"
            className="uv-btn"
            aria-label="Zoom out"
            onClick={() => stepZoom(-0.25)}
          >
            −
          </button>
          <span className="text-xs px-1">{Math.round(view.zoom * 100)}%</span>
          <button
            type="button"
            className="uv-btn"
            aria-label="Zoom in"
            onClick={() => stepZoom(0.25)}
          >
            +
          </button>
          <button
            type="button"
            className="uv-btn"
            onClick={() => setView(initialView)}
          >
            Reset
          </button>
          <button type="button" className="uv-btn" onClick={onExportSvg}>
            Export SVG
          </button>
          <button type="button" className="uv-btn" onClick={onExportPng}>
            Export PNG
          </button>
          <button type="button" className="uv-btn" autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </header>
      <div
        ref={canvasRef}
        className="uv-dialog-canvas"
        onPointerDown={(event) => {
          if (payload.kind==="specialized" || event.button !== 0 || pointers.current.size >= 2) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        }}
        onPointerMove={(event) => {
          const previous = pointers.current.get(event.pointerId);
          if (!previous) return;
          const next = { x: event.clientX, y: event.clientY };
          const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
          pointers.current.set(event.pointerId, next);
          if (!other) {
            setView((current) => ({ ...current, x: current.x + next.x - previous.x, y: current.y + next.y - previous.y }));
            return;
          }
          const previousDistance = distance(previous, other);
          if (previousDistance < 1) return;
          const from = relativeToCanvas(midpoint(previous, other), event.currentTarget);
          const to = relativeToCanvas(midpoint(next, other), event.currentTarget);
          const ratio = distance(next, other) / previousDistance;
          setView((current) => zoomAround(current, current.zoom * ratio, from, to));
        }}
        onPointerUp={(event) => { pointers.current.delete(event.pointerId); }}
        onPointerCancel={(event) => { pointers.current.delete(event.pointerId); }}
        onLostPointerCapture={(event) => { pointers.current.delete(event.pointerId); }}
      >
        {payload.kind==="specialized" ? open&&<div className="vl-inline" style={{width:"min(100%,780px)",transform:`scale(${view.zoom})`}}><LessonIllustration key={selectedRevision} visual={payload.specialized}/></div> : <div
          className={artifact.payload.kind === "svg" ? "uv-dialog-figure uv-raw-svg" : "uv-dialog-figure"}
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
            transformOrigin: "center center",
          }}
          dangerouslySetInnerHTML={{ __html: svgToShow }}
        />}
      </div>
    </dialog>
  );
}
