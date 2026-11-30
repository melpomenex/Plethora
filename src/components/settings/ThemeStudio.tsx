import { useEffect, useMemo, useState } from "react";
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  Check,
  Copy,
  Download,
  MagnifyingGlass,
  Palette,
  Warning,
  X,
} from "@phosphor-icons/react";
import { useTheme } from "../../contexts/ThemeContext";
import type { DynamicModifierKind, Theme, ThemeId, ThemeSurfaceTexture, ThemeVariant } from "../../types/theme";
import { exportThemePackage } from "../../themes/themePortability";
import { LAYERED_SCENES } from "../common/ambient/renderer/layered";
import {
  STUDIO_PREVIEW_SURFACES,
  StudioPreviewStage,
} from "./studio/StudioPreviewStage";
import {
  type StudioPreviewSurface,
  type StudioSection,
  useThemeStudioState,
} from "./studio/useThemeStudioState";

export interface ThemeStudioProps {
  baseTheme?: ThemeId;
  onClose: () => void;
  onSave: (theme: Theme) => void;
  onApply?: (theme: Theme) => void;
}

const SECTION_TABS: { id: StudioSection; label: string; keywords: string }[] = [
  { id: "colors", label: "Colors", keywords: "background surface primary text border accent" },
  { id: "materials", label: "Materials", keywords: "texture opacity blur glass marble parchment" },
  { id: "typography", label: "Typography", keywords: "font heading reader sans serif mono" },
  { id: "geometry", label: "Geometry", keywords: "radius border shadow" },
  { id: "background", label: "Background & Motion", keywords: "animation scene parallax" },
  { id: "reader", label: "Reader", keywords: "epub pdf scroll selection annotation" },
  { id: "dynamic", label: "Dynamic", keywords: "circadian seasons weather focus audio" },
];

const TEXTURE_OPTIONS: ThemeSurfaceTexture[] = [
  "none",
  "parchment",
  "marble",
  "paper",
  "scanline",
  "grid",
  "botanical",
  "brushed-metal",
  "glass",
];

const DYNAMIC_MODIFIER_OPTIONS: { kind: DynamicModifierKind; label: string }[] = [
  { kind: "circadian", label: "Circadian (Time of day)" },
  { kind: "seasons", label: "Seasons" },
  { kind: "adaptive-reader", label: "Adaptive Reader (Book covers)" },
  { kind: "adaptive-media", label: "Adaptive Media (Audio/Video)" },
  { kind: "flow-state", label: "Flow State (Focus sessions)" },
  { kind: "deep-focus", label: "Deep Focus (Distraction-free)" },
  { kind: "ambient-audio", label: "Ambient Audio (Local reactive)" },
];

export function ThemeStudio({ baseTheme, onClose, onSave, onApply }: ThemeStudioProps) {
  const { themes, theme: activeTheme, previewCustomTheme } = useTheme();
  const resolvedBase = useMemo(
    () => (baseTheme ? themes.find((t) => t.id === baseTheme) : undefined) ?? activeTheme ?? themes[0],
    [baseTheme, themes, activeTheme]
  );

  const {
    draft,
    initialTheme,
    canUndo,
    canRedo,
    contrastAudit,
    updateDraft,
    toggleDynamicModifier,
    undo,
    redo,
    resetAll,
    fixContrast,
  } = useThemeStudioState(resolvedBase);

  const [section, setSection] = useState<StudioSection>("colors");
  const [surface, setSurface] = useState<StudioPreviewSurface>("dashboard");
  const [search, setSearch] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [liveGlobalPreview, setLiveGlobalPreview] = useState(false);

  useEffect(() => {
    if (!previewCustomTheme) return;
    if (liveGlobalPreview) {
      previewCustomTheme(draft);
    } else {
      previewCustomTheme(null);
    }
    return () => {
      previewCustomTheme(null);
    };
  }, [draft, liveGlobalPreview, previewCustomTheme]);

  const visibleTabs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return SECTION_TABS;
    return SECTION_TABS.filter(
      (t) => t.label.toLowerCase().includes(q) || t.keywords.includes(q)
    );
  }, [search]);

  const handleColorChange = (key: keyof Theme["colors"], value: string) => {
    updateDraft((prev) => ({
      ...prev,
      colors: { ...prev.colors, [key]: value },
    }));
  };

  const handleResetColor = (key: keyof Theme["colors"]) => {
    updateDraft((prev) => ({
      ...prev,
      colors: { ...prev.colors, [key]: initialTheme.colors[key] },
    }));
  };

  const handleExportPackage = () => {
    const json = exportThemePackage(draft);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${draft.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "theme"}.plethora-theme.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCancel = () => {
    previewCustomTheme?.(null);
    onClose();
  };

  const handleSaveNew = () => {
    previewCustomTheme?.(null);
    onSave({ ...draft, id: `custom-${Date.now()}` });
    onClose();
  };

  const handleApply = () => {
    previewCustomTheme?.(null);
    if (onApply) {
      onApply(draft);
    } else {
      onSave(draft);
    }
    onClose();
  };

  return (
    <div className="theme-studio p-5 space-y-4 max-h-[88vh] overflow-y-auto" role="region" aria-label="Theme Studio">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-2.5">
          <Palette className="w-6 h-6 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Theme Studio</h2>
            <p className="text-xs text-muted-foreground">
              Design colors, materials, typography, scenes, and dynamic modifiers
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo"
            className="p-2 rounded-lg border border-border hover:bg-muted disabled:opacity-40"
          >
            <ArrowCounterClockwise className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo"
            className="p-2 rounded-lg border border-border hover:bg-muted disabled:opacity-40"
          >
            <ArrowClockwise className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={resetAll}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-border hover:bg-muted"
          >
            Reset All
          </button>
          <button
            type="button"
            onClick={handleExportPackage}
            title="Export Portable Theme Package"
            className="p-2 rounded-lg border border-border hover:bg-muted"
            aria-label="Export Package"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Close Theme Studio"
            className="p-2 rounded-lg hover:bg-muted"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Metadata + Search */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground">Theme Name</label>
          <input
            type="text"
            value={draft.name}
            onChange={(e) => updateDraft((p) => ({ ...p, name: e.target.value }))}
            className="mt-1 w-full px-3 py-1.5 rounded-lg border border-border bg-input text-sm"
            aria-label="Theme Name"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">Variant</label>
          <div className="mt-1 flex gap-2">
            {(["dark", "light"] as ThemeVariant[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => updateDraft((p) => ({ ...p, variant: v }))}
                className={`flex-1 py-1.5 rounded-lg border text-xs font-medium capitalize ${
                  draft.variant === v ? "border-primary bg-primary/15 text-primary" : "border-border"
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">Search Studio Controls</label>
          <div className="mt-1 relative">
            <MagnifyingGlass className="w-4 h-4 absolute left-2.5 top-2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter controls..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-border bg-input text-sm"
            />
          </div>
        </div>
      </div>

      {/* Contrast Warning Banner */}
      {!contrastAudit.passesAA && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs"
        >
          <div className="flex items-center gap-2">
            <Warning className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              WCAG AA contrast warning: {contrastAudit.issues.map((i) => `${i.pair} (${i.ratio}:1)`).join(", ")}
            </span>
          </div>
          <button
            type="button"
            onClick={fixContrast}
            className="px-2.5 py-1 rounded bg-primary text-primary-foreground font-medium shrink-0"
          >
            Auto-Fix Contrast
          </button>
        </div>
      )}

      {/* Main Split: Controls + Multi-Surface Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Controls Column */}
        <div className="lg:col-span-6 space-y-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Studio Sections">
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={section === tab.id}
                onClick={() => setSection(tab.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                  section === tab.id
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border hover:bg-muted"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-3 rounded-xl border border-border bg-card space-y-3">
            {section === "colors" && (
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ["background", "Background"],
                    ["onBackground", "Foreground"],
                    ["surface", "Surface"],
                    ["onSurface", "On Surface"],
                    ["primary", "Primary Accent"],
                    ["onPrimary", "On Primary"],
                    ["secondary", "Secondary"],
                    ["border", "Border"],
                    ["text", "Text"],
                    ["link", "Link"],
                  ] as [keyof Theme["colors"], string][]
                ).map(([key, label]) => (
                  <div key={key} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-medium text-muted-foreground">{label}</label>
                      <button
                        type="button"
                        onClick={() => handleResetColor(key)}
                        className="text-[10px] text-muted-foreground hover:text-foreground"
                        title={`Reset ${label}`}
                      >
                        Reset
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={draft.colors[key]?.startsWith("#") ? draft.colors[key] : "#3b82f6"}
                        onChange={(e) => handleColorChange(key, e.target.value)}
                        className="w-7 h-7 rounded border border-border cursor-pointer"
                        aria-label={`${label} color picker`}
                      />
                      <input
                        type="text"
                        value={draft.colors[key] || ""}
                        onChange={(e) => handleColorChange(key, e.target.value)}
                        className="flex-1 px-2 py-1 rounded border border-border bg-input text-xs font-mono"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {section === "materials" && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-medium text-muted-foreground">Surface Texture</label>
                  <select
                    value={draft.materials?.texture ?? "none"}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        materials: { ...p.materials, texture: e.target.value as ThemeSurfaceTexture },
                      }))
                    }
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-border bg-input"
                  >
                    {TEXTURE_OPTIONS.map((tex) => (
                      <option key={tex} value={tex}>
                        {tex}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-medium text-muted-foreground">
                    Panel Opacity ({Math.round((draft.materials?.panelOpacity ?? 1) * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.4}
                    max={1}
                    step={0.05}
                    value={draft.materials?.panelOpacity ?? 1}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        materials: { ...p.materials, panelOpacity: Number(e.target.value) },
                      }))
                    }
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="font-medium text-muted-foreground">
                    Backdrop Blur ({draft.materials?.backdropBlur ?? 0}px)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={2}
                    value={draft.materials?.backdropBlur ?? 0}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        materials: { ...p.materials, backdropBlur: Number(e.target.value) },
                      }))
                    }
                    className="w-full"
                  />
                </div>
              </div>
            )}

            {section === "typography" && (
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="font-medium text-muted-foreground">Interface Font</label>
                  <input
                    type="text"
                    value={draft.typography.fontFamily}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        typography: { ...p.typography, fontFamily: e.target.value },
                      }))
                    }
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-border bg-input"
                  />
                </div>
                <div>
                  <label className="font-medium text-muted-foreground">Heading Font</label>
                  <input
                    type="text"
                    value={draft.typography.headingFontFamily || ""}
                    placeholder="Inherits interface font"
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        typography: { ...p.typography, headingFontFamily: e.target.value || undefined },
                      }))
                    }
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-border bg-input"
                  />
                </div>
                <div>
                  <label className="font-medium text-muted-foreground">Reader Font</label>
                  <input
                    type="text"
                    value={draft.typography.readerFontFamily || ""}
                    placeholder="Inherits interface font"
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        typography: { ...p.typography, readerFontFamily: e.target.value || undefined },
                      }))
                    }
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-border bg-input"
                  />
                </div>
              </div>
            )}

            {section === "geometry" && (
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="font-medium text-muted-foreground">Card Corner Radius</label>
                  <select
                    value={draft.radius.lg}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        radius: { ...p.radius, lg: e.target.value },
                      }))
                    }
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-border bg-input"
                  >
                    <option value="0">Sharp (0px)</option>
                    <option value="0.25rem">Subtle (4px)</option>
                    <option value="0.5rem">Standard (8px)</option>
                    <option value="0.75rem">Rounded (12px)</option>
                    <option value="1rem">Soft (16px)</option>
                  </select>
                </div>
              </div>
            )}

            {section === "background" && (
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="font-medium text-muted-foreground">Procedural Scene</label>
                  <select
                    value={draft.effects?.backgroundAnimation ?? ""}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        effects: {
                          ...p.effects,
                          backgroundAnimation: e.target.value || undefined,
                        },
                      }))
                    }
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-border bg-input"
                  >
                    <option value="">None (Static)</option>
                    {Object.keys(LAYERED_SCENES).map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {section === "reader" && (
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="font-medium text-muted-foreground">Reader Background</label>
                  <input
                    type="text"
                    value={draft.reader?.background || ""}
                    placeholder={draft.colors.surface}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        reader: { ...p.reader, background: e.target.value || undefined },
                      }))
                    }
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-border bg-input font-mono"
                  />
                </div>
                <div>
                  <label className="font-medium text-muted-foreground">Reader Text Color</label>
                  <input
                    type="text"
                    value={draft.reader?.text || ""}
                    placeholder={draft.colors.onSurface}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        reader: { ...p.reader, text: e.target.value || undefined },
                      }))
                    }
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-border bg-input font-mono"
                  />
                </div>
              </div>
            )}

            {section === "dynamic" && (
              <div className="space-y-2 text-xs">
                {DYNAMIC_MODIFIER_OPTIONS.map((opt) => {
                  const active = Boolean(
                    draft.dynamicModifiers?.some((m) => m.kind === opt.kind && m.enabled)
                  );
                  return (
                    <label key={opt.kind} className="flex items-center justify-between py-1 cursor-pointer">
                      <span>{opt.label}</span>
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={(e) => toggleDynamicModifier(opt.kind, e.target.checked)}
                      />
                    </label>
                  );
                })}
              </div>
            )}

            {/* Advanced collapsed by default */}
            <div className="pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                {showAdvanced ? "Hide Advanced Settings" : "Show Advanced Settings"}
              </button>
              {showAdvanced && (
                <div className="mt-2 space-y-2 text-xs">
                  <label className="block font-medium text-muted-foreground">Description</label>
                  <input
                    type="text"
                    value={draft.description || ""}
                    onChange={(e) => updateDraft((p) => ({ ...p, description: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded border border-border bg-input"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Live Multi-Surface Preview Column */}
        <div className="lg:col-span-6 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">Live Interface Preview</span>
            <label className="flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={liveGlobalPreview}
                onChange={(e) => setLiveGlobalPreview(e.target.checked)}
              />
              Preview on live app
            </label>
          </div>
          <div className="flex flex-wrap gap-1">
            {STUDIO_PREVIEW_SURFACES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSurface(s.id)}
                className={`px-2 py-0.5 rounded text-[11px] border ${
                  surface === s.id
                    ? "border-primary bg-primary/15 text-primary font-medium"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <StudioPreviewStage theme={draft} surface={surface} />
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
        <button
          type="button"
          onClick={handleCancel}
          className="px-4 py-2 rounded-lg border border-border hover:bg-muted text-sm"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSaveNew}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 text-sm font-medium"
        >
          <Copy className="w-4 h-4" />
          Save as New Theme
        </button>
        <button
          type="button"
          onClick={handleApply}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 text-sm font-medium"
        >
          <Check className="w-4 h-4" />
          Apply
        </button>
      </div>
    </div>
  );
}
