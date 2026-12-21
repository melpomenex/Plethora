import { useCallback, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { LessonVisual } from "../../lib/ai/schemas/lessonVisual";
import { buildVisualArtifactFromPayload } from "../../lib/visuals/agent/orchestrator";
import { saveVisualArtifact } from "../../lib/visuals/persistence/repository";
import { renderSvgToPng } from "../../lib/visuals/svg/runtime";
import type {
  VisualArtifactPayload,
  VisualArtifactV2,
  VisualProvenance,
  VisualSourceRef,
} from "../../lib/visuals/types";
import { LessonIllustration } from "../study-plans/lessons/LessonIllustration";
import { ExpandedDiagramDialog } from "./ExpandedDiagramDialog";
import "./visualDiagram.css";

const InteractiveVisualWidget = lazy(() =>
  import("./InteractiveVisualWidget").then((m) => ({
    default: m.InteractiveVisualWidget,
  }))
);

export interface UniversalDiagramCardProps {
  artifact?: VisualArtifactV2;
  payload?: VisualArtifactPayload;
  legacyVisual?: LessonVisual;
  title?: string;
  description?: string;
  provenance?: VisualProvenance;
  conversationId?: string;
  messageId?: string;
  partial?: boolean;
  streaming?: boolean;
  onRetry?: () => void;
  onSimplify?: () => void;
  onCancel?: () => void;
  onSourceClick?: (ref: VisualSourceRef) => void;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function UniversalDiagramCard({
  artifact: providedArtifact,
  payload,
  legacyVisual,
  title,
  description,
  provenance,
  conversationId,
  messageId,
  partial = false,
  streaming = false,
  onRetry,
  onSimplify,
  onCancel,
  onSourceClick,
}: UniversalDiagramCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exploration, setExploration] = useState<{artifact:VisualArtifactV2;svg:string}|null>(null);
  const persistedRef = useRef<string | null>(null);

  const resolvedArtifact = useMemo<VisualArtifactV2 | null>(() => {
    if (providedArtifact) return providedArtifact;
    if (partial) return null;
    if (payload) {
      return buildVisualArtifactFromPayload(payload, {
        title,
        description,
        provenance,
        conversationId,
        messageId,
      });
    }
    if (legacyVisual) {
      return buildVisualArtifactFromPayload(
        { kind: "specialized", specialized: legacyVisual },
        {
          title,
          description,
          provenance,
          conversationId,
          messageId,
        }
      );
    }
    return null;
  }, [
    providedArtifact,
    partial,
    payload,
    legacyVisual,
    title,
    description,
    provenance,
    conversationId,
    messageId,
  ]);

  const updateExploration=useCallback((svg:string)=>{
    if(resolvedArtifact)setExploration({artifact:resolvedArtifact,svg});
  },[resolvedArtifact]);
  useEffect(() => {
    if (streaming || partial || !resolvedArtifact || resolvedArtifact.validation.status==="invalid" || !conversationId) return;
    const key = `${resolvedArtifact.id}:${resolvedArtifact.updatedAt}`;
    if (persistedRef.current === key) return;
    persistedRef.current = key;
    void saveVisualArtifact(resolvedArtifact).catch(() => {
      // Non-fatal: diagram still renders inline
    });
  }, [resolvedArtifact, conversationId, streaming, partial]);

  if (streaming) {
    return (
      <figure className="uv-card" aria-busy="true">
        <div className="uv-placeholder">
          <span>Drawing diagram…</span>
          {onCancel && (
            <button type="button" className="uv-btn" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      </figure>
    );
  }

  if (!resolvedArtifact || !resolvedArtifact.validation.structuralValid || (!providedArtifact && resolvedArtifact.validation.status==="invalid")) {
    return (
      <figure className="uv-card">
        <div className="uv-placeholder">
          <span>Diagram unavailable. See the explanation above or ask to redraw it.</span>
          <div className="uv-actions">
            {onRetry && (
              <button type="button" className="uv-btn" onClick={onRetry}>
                Retry diagram
              </button>
            )}
            {onSimplify && (
              <button type="button" className="uv-btn" onClick={onSimplify}>
                Simplify diagram
              </button>
            )}
          </div>
        </div>
      </figure>
    );
  }

  const activeSvg = exploration?.artifact===resolvedArtifact?exploration.svg:resolvedArtifact.sanitizedSvg;
  const slug = (resolvedArtifact.title || "diagram")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "diagram";

  const handleExportSvg = () => {
    const blob = new Blob([activeSvg], { type: "image/svg+xml;charset=utf-8" });
    downloadBlob(blob, `${slug}.svg`);
  };

  const handleExportPng = async () => {
    try {
      const rendered = await renderSvgToPng(activeSvg, {
        width: resolvedArtifact.dimensions.width,
        height: resolvedArtifact.dimensions.height,
      });
      const base64 = rendered.dataUrl.split(",")[1] ?? "";
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      downloadBlob(new Blob([bytes], { type: "image/png" }), `${slug}.png`);
    } catch {
      handleExportSvg();
    }
  };

  const handleCopySvg = async () => {
    try {
      await navigator.clipboard?.writeText(activeSvg);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable in test/restricted context
    }
  };

  const provenanceLabel =
    resolvedArtifact.provenance.kind === "source-annotated"
      ? "Source-annotated"
      : resolvedArtifact.provenance.kind === "source-derived"
        ? "Based on your source"
        : "Illustrative diagram";

  const isLegacySpecialized =
    resolvedArtifact.payload.kind === "specialized";

  return (
    <figure className="uv-card" data-visual-artifact-id={resolvedArtifact.id}>
      <div className="uv-header">
        <div className="uv-title-group">
          <figcaption className="uv-title">{resolvedArtifact.title}</figcaption>
          <span
            className={`uv-badge ${
              resolvedArtifact.provenance.kind !== "general-knowledge"
                ? "uv-badge--grounded"
                : ""
            }`}
          >
            {provenanceLabel}
          </span>
        </div>
        <div className="uv-actions">
          <button
            type="button"
            className="uv-btn"
            aria-label={isLegacySpecialized?"Expand diagram":undefined}
            onClick={() => setExpanded(true)}
          >
            Expand
          </button>
          <button type="button" className="uv-btn" onClick={handleExportSvg}>
            SVG
          </button>
          <button type="button" className="uv-btn" onClick={handleExportPng}>
            PNG
          </button>
          <button type="button" className="uv-btn" onClick={handleCopySvg}>
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      <div className={isLegacySpecialized?"uv-viewport vl-inline":"uv-viewport"}>
        {isLegacySpecialized && resolvedArtifact.payload.kind === "specialized" ? (
          <LessonIllustration visual={resolvedArtifact.payload.specialized} />
        ) : resolvedArtifact.payload.kind === "interactive" ? (
          <Suspense fallback={<div className="uv-placeholder">Loading interactive diagram…</div>}>
            <InteractiveVisualWidget
              spec={resolvedArtifact.payload.interactive}
              key={resolvedArtifact.id}
              onSvgChange={updateExploration}
            />
          </Suspense>
        ) : resolvedArtifact.payload.kind === "annotated-figure" ? (
          <div className="uv-svg-frame relative">
            <img
              src={resolvedArtifact.payload.annotatedFigure.imageDataUrl}
              alt={resolvedArtifact.title}
              style={{ maxWidth: "100%", height: "auto" }}
            />
          </div>
        ) : (
          <div
            className={resolvedArtifact.payload.kind === "svg" ? "uv-svg-frame uv-raw-svg" : "uv-svg-frame"}
            role="img"
            aria-label={resolvedArtifact.description || resolvedArtifact.title}
            dangerouslySetInnerHTML={{ __html: resolvedArtifact.sanitizedSvg }}
          />
        )}
      </div>

      {(resolvedArtifact.description ||
        (resolvedArtifact.provenance.sourceRefs?.length ?? 0) > 0) && (
        <div className="uv-footer">
          {resolvedArtifact.description && <p className="m-0">{resolvedArtifact.description}</p>}
          {resolvedArtifact.provenance.sourceRefs &&
            resolvedArtifact.provenance.sourceRefs.length > 0 && (
              <div className="uv-source-links">
                {resolvedArtifact.provenance.sourceRefs.map((ref, idx) => (
                  <button
                    key={`${ref.documentId ?? "doc"}:${ref.page ?? idx}:${idx}`}
                    type="button"
                    className="uv-source-chip"
                    onClick={() => onSourceClick?.(ref)}
                  >
                    {ref.documentTitle ?? "Source"}
                    {ref.page ? ` p.${ref.page}` : ""}
                    {ref.labelId ? ` (${ref.labelId})` : ""}
                  </button>
                ))}
              </div>
            )}
        </div>
      )}

      <ExpandedDiagramDialog
        artifact={{ ...resolvedArtifact, sanitizedSvg: activeSvg }}
        open={expanded}
        onClose={() => setExpanded(false)}
        onExportSvg={handleExportSvg}
        onExportPng={handleExportPng}
      />
    </figure>
  );
}
