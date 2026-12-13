import React, { useId } from "react";
import { X } from "@phosphor-icons/react";
import { cn } from "../../utils";
import { useI18n } from "../../lib/i18n";
import { useDialogFocus } from "../md3/Dialog";
import { resolveReadingControlsPosition, type ReadingControlsPosition } from "../../stores/settingsStore";

const dockEdges = ["bottom", "top", "left", "right"] as const;

export interface ScrollComposition {
  documents: number;
  extracts: number;
  flashcards: number;
}

/**
 * What the last-built Optimal Session supplied per type, and how far each
 * type fell short of its configured share. `null` (or a missing prop) means
 * no note — either no session was built yet or the session was list-sourced,
 * where composition is only a thinning guide and top-ups can fill the gap.
 */
export interface CompositionReport {
  counts: ScrollComposition;
  shortfall: ScrollComposition;
}

interface ScrollQueueSettingsProps {
  isOpen: boolean;
  onClose: () => void;
  composition: ScrollComposition;
  autoProceed: boolean;
  wheelNavigationEnabled?: boolean;
  readingControlsPosition?: ReadingControlsPosition;
  recentReadingDecision?: string;
  onUndoReadingDecision?: () => void;
  undoReadingDecisionPending?: boolean;
  ratingOrbsPosition?: "left" | "right" | "top" | "bottom";
  onUpdateSetting: (key: string, value: number | boolean | string) => void;
  onUpdateComposition: (composition: ScrollComposition) => void;
  compositionReport?: CompositionReport | null;
}

const COMPOSITION_SLIDERS = [
  { key: "documents", id: "composition-documents", labelKey: "queue.compositionDocuments" },
  { key: "extracts", id: "composition-extracts", labelKey: "queue.compositionExtracts" },
  { key: "flashcards", id: "composition-flashcards", labelKey: "queue.compositionFlashcards" },
] as const;

export const ScrollQueueSettings = React.memo(function ScrollQueueSettings({
  isOpen,
  onClose,
  composition,
  autoProceed,
  wheelNavigationEnabled = true,
  ratingOrbsPosition,
  readingControlsPosition,
  recentReadingDecision,
  onUndoReadingDecision,
  undoReadingDecisionPending,
  onUpdateSetting,
  onUpdateComposition,
  compositionReport,
}: ScrollQueueSettingsProps) {
  const { t } = useI18n();
  const titleId = useId();
  const panelRef = useDialogFocus(isOpen, onClose);
  if (!isOpen) return null;

  const shortTypes = compositionReport
    ? COMPOSITION_SLIDERS.filter(({ key }) => compositionReport.shortfall[key] > 0)
    : [];

  return (
    <div className="fixed inset-0 flex items-center justify-center z-[60] bg-black/50 backdrop-blur-sm pointer-events-auto">
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className="bg-background border border-border rounded-xl shadow-2xl w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-auto overscroll-contain mx-4 p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 id={titleId} className="text-xl font-semibold text-foreground">{t("queueScroll.queueSettingsTitle")}</h2>
          <button onClick={onClose} aria-label={t("common.close")} className="p-2 rounded-lg hover:bg-muted transition-colors">
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        <div className="space-y-6">
          <div>
            {COMPOSITION_SLIDERS.map(({ key, id, labelKey }) => (
              <div key={key} className="mb-5 last:mb-0">
                <div className="flex items-center justify-between mb-3">
                  <label htmlFor={id} className="text-sm font-medium text-foreground">
                    {t(labelKey)}
                  </label>
                  <span className="text-sm font-mono text-primary">{composition[key]}%</span>
                </div>
                <input
                  id={id}
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={composition[key]}
                  onChange={(e) =>
                    onUpdateComposition({
                      ...composition,
                      [key]: parseInt(e.target.value),
                    })
                  }
                  className="w-full h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                />
              </div>
            ))}
            <p className="text-xs text-muted-foreground mt-2">
              {t("queue.compositionHelp")}
            </p>
            {shortTypes.length > 0 && compositionReport && (
              <div role="note" className="text-xs text-amber-600 dark:text-amber-400 mt-2 space-y-0.5">
                {shortTypes.map(({ key, labelKey }) => (
                  <p key={key}>
                    {t("queue.compositionShortfall", {
                      type: t(labelKey),
                      count: String(compositionReport.counts[key]),
                      share: String(composition[key]),
                    })}
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <div>
              <label htmlFor="auto-proceed-toggle" className="text-sm font-medium text-foreground">{t("queueScroll.autoProceed")}</label>
              <p className="text-xs text-muted-foreground mt-1">
                {t("queueScroll.autoProceedHelp")}
              </p>
            </div>
            <button
              id="auto-proceed-toggle"
              onClick={() => onUpdateSetting("autoProceed", !autoProceed)}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                autoProceed ? "bg-primary" : "bg-muted"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                  autoProceed ? "translate-x-6" : "translate-x-1"
                )}
              />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <label htmlFor="wheel-navigation-toggle" className="text-sm font-medium text-foreground">{t("queueScroll.wheelNavigation")}</label>
              <p className="text-xs text-muted-foreground mt-1">
                {t("queueScroll.wheelNavigationHelp")}
              </p>
            </div>
            <button
              id="wheel-navigation-toggle"
              role="switch"
              aria-checked={wheelNavigationEnabled}
              onClick={() => onUpdateSetting("wheelNavigationEnabled", !wheelNavigationEnabled)}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                wheelNavigationEnabled ? "bg-primary" : "bg-muted"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                  wheelNavigationEnabled ? "translate-x-6" : "translate-x-1"
                )}
              />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label htmlFor="reading-controls-position" className="text-sm font-medium text-foreground">
                {t("queueScroll.readingPosition")}
              </label>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("queueScroll.readingPositionHelp")}
              </p>
            </div>
            <select
              id="reading-controls-position"
              value={resolveReadingControlsPosition(readingControlsPosition)}
              onChange={(event) => onUpdateSetting("readingControlsPosition", resolveReadingControlsPosition(event.target.value))}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2"
            >
              {dockEdges.map((edge) => <option key={edge} value={edge}>{t(`queueScroll.dock.${edge}`)}</option>)}
            </select>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <label htmlFor="rating-orbs-position" className="text-sm font-medium text-foreground">{t("queueScroll.ratingPosition")}</label>
              <p className="text-xs text-muted-foreground mt-1">
                {t("queueScroll.ratingPositionHelp")}
              </p>
            </div>
            <select
              id="rating-orbs-position"
              value={ratingOrbsPosition ?? "right"}
              onChange={(e) => onUpdateSetting("ratingOrbsPosition", e.target.value)}
              className="bg-background border border-input rounded-md px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 pointer-events-auto"
            >
              {dockEdges.map((edge) => <option key={edge} value={edge}>{t(`queueScroll.dock.${edge}`)}</option>)}
            </select>
          </div>
        </div>

        {onUndoReadingDecision && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">{t("queueScroll.lastReadingDecision")}</p>
              <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{recentReadingDecision}</p>
            </div>
            <button type="button" className="min-h-11 rounded border border-border px-3 text-sm"
              onClick={onUndoReadingDecision} disabled={undoReadingDecisionPending}>
              {t("queue.undo")}
            </button>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-border">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity"
          >
            {t("common.done")}
          </button>
        </div>
      </div>
    </div>
  );
});
