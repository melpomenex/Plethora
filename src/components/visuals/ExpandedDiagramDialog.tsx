import { useEffect, useRef, useState } from "react";
import type { VisualArtifactV2 } from "../../lib/visuals/types";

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
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const [selectedRevision, setSelectedRevision] = useState<number>(
    artifact.revisions[artifact.revisions.length - 1]?.revision ?? 1
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setSelectedRevision(artifact.revisions[artifact.revisions.length - 1]?.revision ?? 1);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, artifact.revisions]);

  const activeRevision =
    artifact.revisions.find((r) => r.revision === selectedRevision) ??
    artifact.revisions[artifact.revisions.length - 1];
  const svgToShow = activeRevision?.sanitizedSvg ?? artifact.sanitizedSvg;

  return (
    <dialog
      ref={dialogRef}
      className="uv-dialog"
      aria-label={artifact.title || "Expanded diagram"}
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === "+" || e.key === "=") setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)));
        else if (e.key === "-") setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)));
        else if (e.key === "0") {
          setZoom(1);
          setPan({ x: 0, y: 0 });
        }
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
            onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))}
          >
            −
          </button>
          <span className="text-xs px-1">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="uv-btn"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
          >
            +
          </button>
          <button
            type="button"
            className="uv-btn"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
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
        className="uv-dialog-canvas"
        onPointerDown={(e) => {
          dragRef.current = {
            x: e.clientX,
            y: e.clientY,
            startX: pan.x,
            startY: pan.y,
          };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          setPan({
            x: dragRef.current.startX + (e.clientX - dragRef.current.x),
            y: dragRef.current.startY + (e.clientY - dragRef.current.y),
          });
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      >
        <div
          className={artifact.payload.kind === "svg" ? "uv-dialog-figure uv-raw-svg" : "uv-dialog-figure"}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
            transition: dragRef.current ? "none" : "transform 120ms ease",
          }}
          dangerouslySetInnerHTML={{ __html: svgToShow }}
        />
      </div>
    </dialog>
  );
}
