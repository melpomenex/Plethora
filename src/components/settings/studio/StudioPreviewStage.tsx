import React from "react";
import type { Theme } from "../../../types/theme";
import type { StudioPreviewSurface } from "./useThemeStudioState";

export const STUDIO_PREVIEW_SURFACES: { id: StudioPreviewSurface; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "library", label: "Library" },
  { id: "epub", label: "EPUB Reader" },
  { id: "pdf", label: "PDF Reader" },
  { id: "flashcard", label: "Flashcards" },
  { id: "scroll", label: "Scroll Mode" },
  { id: "study", label: "Study Mode" },
  { id: "study-plans", label: "Study Plans" },
  { id: "knowledge-graph", label: "Knowledge Graph" },
  { id: "smart-feeds", label: "Smart Feeds" },
  { id: "media-player", label: "Media Player" },
];

export function StudioPreviewStage({
  theme,
  surface,
}: {
  theme: Theme;
  surface: StudioPreviewSurface;
}) {
  const c = theme.colors;
  const headingFont = theme.typography.headingFontFamily || theme.typography.fontFamily;
  const readerFont = theme.reader?.fontFamily || theme.typography.readerFontFamily || theme.typography.fontFamily;
  const readerBg = theme.reader?.background || c.surface;
  const readerText = theme.reader?.text || c.onSurface;
  const panelStyle: React.CSSProperties = {
    backgroundColor: c.card || c.surface,
    borderColor: c.border || c.outline,
    borderRadius: theme.radius.lg,
    boxShadow: theme.materials?.accentGlow && theme.materials.accentGlow !== "none" ? theme.materials.accentGlow : theme.shadows.sm,
  };

  return (
    <div
      data-testid="studio-preview-stage"
      data-preview-surface={surface}
      className="rounded-xl border overflow-hidden transition-colors"
      style={{
        backgroundColor: c.background,
        color: c.onBackground,
        borderColor: c.border || c.outline,
        fontFamily: theme.typography.fontFamily,
      }}
    >
      {/* Mini app chrome */}
      <div
        className="px-3 py-2 border-b flex items-center justify-between text-xs"
        style={{ backgroundColor: c.toolbar, borderColor: c.border || c.outline }}
      >
        <span className="font-semibold" style={{ fontFamily: headingFont }}>
          Plethora — {STUDIO_PREVIEW_SURFACES.find((s) => s.id === surface)?.label}
        </span>
        <span
          className="px-2 py-0.5 rounded-full text-[10px] font-medium"
          style={{ backgroundColor: c.primary, color: c.onPrimary }}
        >
          {theme.variant.toUpperCase()}
        </span>
      </div>

      <div className="p-3 grid grid-cols-4 gap-2.5 min-h-[190px]">
        {/* Mini sidebar */}
        <div
          className="col-span-1 rounded-lg p-2 space-y-1.5 border text-[11px]"
          style={{ backgroundColor: c.sidebar, borderColor: c.outlineVariant }}
        >
          <div className="h-2 rounded w-3/4" style={{ backgroundColor: c.primary }} />
          <div className="h-1.5 rounded w-full opacity-70" style={{ backgroundColor: c.textSecondary }} />
          <div className="h-1.5 rounded w-5/6 opacity-50" style={{ backgroundColor: c.textSecondary }} />
          <div className="h-1.5 rounded w-2/3 opacity-50" style={{ backgroundColor: c.textSecondary }} />
        </div>

        {/* Surface-specific representative preview */}
        <div className="col-span-3 space-y-2">
          {(surface === "epub" || surface === "pdf" || surface === "scroll") && (
            <div
              className="p-3 rounded-lg border space-y-1.5"
              style={{
                backgroundColor: readerBg,
                color: readerText,
                borderColor: c.border,
                fontFamily: readerFont,
              }}
            >
              <div className="text-sm font-semibold" style={{ fontFamily: headingFont }}>
                Chapter IV: Foundations of Memory
              </div>
              <p className="text-xs leading-relaxed opacity-90">
                Spaced retrieval strengthens semantic associations across long-term study intervals.{" "}
                <span
                  className="px-1 rounded"
                  style={{ backgroundColor: c.primaryContainer, color: c.onPrimaryContainer }}
                >
                  Active highlight
                </span>
              </p>
            </div>
          )}

          {surface === "flashcard" && (
            <div className="p-3 rounded-lg border space-y-2" style={panelStyle}>
              <div className="text-xs font-medium" style={{ color: c.textSecondary }}>
                FSRS Review • Card 12 of 24
              </div>
              <div className="text-sm font-semibold" style={{ fontFamily: headingFont }}>
                What is the spacing effect in cognitive psychology?
              </div>
              <div className="flex gap-1.5 pt-1">
                {["Again", "Hard", "Good", "Easy"].map((btn, idx) => (
                  <span
                    key={btn}
                    className="px-2 py-1 rounded text-[10px] font-medium"
                    style={{
                      backgroundColor: idx === 2 ? c.primary : c.surfaceVariant,
                      color: idx === 2 ? c.onPrimary : c.onSurface,
                    }}
                  >
                    {btn}
                  </span>
                ))}
              </div>
            </div>
          )}

          {surface === "knowledge-graph" && (
            <div className="p-3 rounded-lg border flex items-center justify-between" style={panelStyle}>
              <svg viewBox="0 0 180 80" className="w-full h-24" aria-hidden="true">
                <line x1="30" y1="45" x2="90" y2="25" stroke={c.outline} strokeWidth="1.5" />
                <line x1="90" y1="25" x2="145" y2="55" stroke={c.secondary} strokeWidth="1.5" />
                <line x1="30" y1="45" x2="145" y2="55" stroke={c.outlineVariant} strokeWidth="1" />
                <circle cx="30" cy="45" r="7" fill={c.primary} />
                <circle cx="90" cy="25" r="9" fill={c.secondary} />
                <circle cx="145" cy="55" r="6" fill={c.link} />
              </svg>
            </div>
          )}

          {surface !== "epub" &&
            surface !== "pdf" &&
            surface !== "scroll" &&
            surface !== "flashcard" &&
            surface !== "knowledge-graph" && (
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-lg border space-y-1" style={panelStyle}>
                  <div className="text-xs font-semibold" style={{ fontFamily: headingFont }}>
                    {STUDIO_PREVIEW_SURFACES.find((s) => s.id === surface)?.label}
                  </div>
                  <div className="text-[11px]" style={{ color: c.textSecondary }}>
                    Semantic surfaces &amp; accents
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border space-y-1" style={panelStyle}>
                  <div className="text-xs font-semibold" style={{ color: c.primary }}>
                    84% Retention
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: c.surfaceVariant }}>
                    <div className="h-full w-4/5 rounded-full" style={{ backgroundColor: c.primary }} />
                  </div>
                </div>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
