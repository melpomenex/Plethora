import { useRef, useCallback, useEffect, useState } from "react";
import { Scan, X } from "@phosphor-icons/react";
import { cn } from "../../utils";

export interface SelectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface OcrRegionSelectorProps {
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
  getCanvas?: () => HTMLCanvasElement | null | undefined;
  isActive: boolean;
  purpose?: "ocr" | "figure";
  onRegionSelected: (rect: SelectionRect) => void;
  onCancel: () => void;
}

const MIN_SELECTION_CSS_PX = 15;

export function OcrRegionSelector({
  canvasRef,
  getCanvas,
  isActive,
  purpose = "ocr",
  onRegionSelected,
  onCancel,
}: OcrRegionSelectorProps) {
  const [selection, setSelection] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Convert pointer event to CSS-pixel coordinates relative to the overlay (which covers the canvas)
  const getRelativePoint = useCallback(
    (e: React.PointerEvent): { x: number; y: number } | null => {
      const overlay = overlayRef.current;
      if (!overlay) return null;
      const rect = overlay.getBoundingClientRect();
      return {
        x: Math.min(rect.width, Math.max(0, e.clientX - rect.left)),
        y: Math.min(rect.height, Math.max(0, e.clientY - rect.top)),
      };
    },
    []
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const point = getRelativePoint(e);
      if (!point) return;

      e.currentTarget.setPointerCapture?.(e.pointerId);
      startPointRef.current = point;
      setIsDragging(true);
      setSelection(null);
    },
    [getRelativePoint]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDragging || !startPointRef.current) return;
      e.preventDefault();
      e.stopPropagation();

      const point = getRelativePoint(e);
      if (!point) return;

      const start = startPointRef.current;
      setSelection({
        x: Math.min(start.x, point.x),
        y: Math.min(start.y, point.y),
        w: Math.abs(point.x - start.x),
        h: Math.abs(point.y - start.y),
      });
    },
    [isDragging, getRelativePoint]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      const start = startPointRef.current;
      if (!start) return;
      e.preventDefault();
      e.stopPropagation();

      const end = getRelativePoint(e);
      setIsDragging(false);
      startPointRef.current = null;
      if (!end) return;
      const w = Math.abs(end.x - start.x);
      const h = Math.abs(end.y - start.y);
      setSelection(w < MIN_SELECTION_CSS_PX || h < MIN_SELECTION_CSS_PX
        ? null : { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w, h });
    },
    [getRelativePoint]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setSelection(null);
        setIsDragging(false);
        startPointRef.current = null;
        onCancel();
      }
    },
    [onCancel]
  );

  useEffect(() => {
    if (!isActive) {
      setSelection(null);
      setIsDragging(false);
      startPointRef.current = null;
      return;
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isActive, handleKeyDown]);

  if (!isActive) return null;

  if (!getCanvas && !canvasRef?.current) return null;

  const toCanvasRect = (sel: typeof selection): SelectionRect | null => {
    const canvas = getCanvas?.() ?? canvasRef?.current;
    if (!canvas) return null;
    const overlayBounds = overlayRef.current?.getBoundingClientRect();
    const canvasBounds = canvas.getBoundingClientRect();
    if (!sel || !overlayBounds || !canvasBounds.width || !canvasBounds.height) return null;
    const sx = canvas.width / canvasBounds.width;
    const sy = canvas.height / canvasBounds.height;
    return {
      x: (sel.x + overlayBounds.left - canvasBounds.left) * sx,
      y: (sel.y + overlayBounds.top - canvasBounds.top) * sy,
      width: sel.w * sx,
      height: sel.h * sy,
    };
  };

  return (
    <div
      ref={overlayRef}
      className="absolute inset-0"
      data-pdf-region-purpose={purpose}
      style={{ zIndex: 50, cursor: "crosshair", touchAction: "none" }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => { startPointRef.current = null; setIsDragging(false); setSelection(null); }}
    >
      {selection && (
        <>
          {/* Dim outside selection */}
          <div
            className="absolute inset-0 bg-black/10 pointer-events-none"
          />

          {/* Selection rectangle */}
          <div
            className={cn(
              "absolute border-2 border-dashed border-blue-500 bg-blue-500/15 pointer-events-none",
              "shadow-[0_0_0_1px_rgba(59,130,246,0.3)]"
            )}
            style={{
              left: selection.x,
              top: selection.y,
              width: selection.w,
              height: selection.h,
            }}
          />

          {/* Floating action bar */}
          {!isDragging && (
            <div
              className="absolute flex items-center gap-2 bg-background/95 backdrop-blur-sm border border-border rounded-lg shadow-lg px-3 py-2"
              style={{
                left: selection.x + selection.w / 2,
                top: purpose === "figure" && selection.y > 62 ? selection.y - 58 : selection.y + selection.h + 8,
                transform: "translateX(-50%)",
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  const canvasRect = toCanvasRect(selection);
                  if (canvasRect) onRegionSelected(canvasRect);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 transition-colors"
              >
                <Scan className="w-3.5 h-3.5" />
                {purpose === "figure" ? "Preview selected figure" : "OCR this region"}
              </button>
              <button
                type="button"
                onClick={() => purpose === "figure" ? onCancel() : setSelection(null)}
                className="flex items-center gap-1.5 px-2 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
