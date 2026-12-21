import { DownloadSimple, Stop } from "@phosphor-icons/react";
import { isManagedVegaReady } from "../../api/layaRuntime";
import { useLayaServerStatus } from "../../hooks/useLayaServerStatus";
import { LAYA_VEGA_PROVIDER_ID } from "../../lib/daqe/decisionModelOptions";
import { clearDecisionObservation } from "../../lib/daqe/decisionModelProbe";
import { useI18n } from "../../lib/i18n";
import { useSettingsStore } from "../../stores/settingsStore";

export function ManagedLayaVegaSetup({ onReady }: { onReady?: () => void }) {
  const { t } = useI18n();
  const { status, starting, supported, error, start, stop } = useLayaServerStatus(true, "vega");
  if (!supported) return null;

  const ready = isManagedVegaReady(status);
  const mismatch = status?.running === true && !ready;
  const failed = error ?? (status?.phase === "error" ? status.detail : null);
  const label = ready ? "daqeModel.vegaReady"
    : mismatch ? "daqeModel.vegaMismatch"
    : status?.phase === "starting" ? "daqeModel.vegaLoading"
    : starting ? "daqeModel.vegaDownloading"
    : "daqeModel.vegaStopped";

  const startIfRequested = async () => {
    const result = await start({ selectProvider: false });
    if (isManagedVegaReady(result) &&
        useSettingsStore.getState().settings.daqe.decisionModelProviderId === LAYA_VEGA_PROVIDER_ID) {
      onReady?.();
    }
  };

  const stopIfRequested = async () => {
    const result = await stop();
    if (result?.phase === "stopped" &&
        useSettingsStore.getState().settings.daqe.decisionModelProviderId === LAYA_VEGA_PROVIDER_ID) {
      clearDecisionObservation();
      onReady?.();
    }
  };

  return (
    <section className="space-y-2 rounded-md border border-border bg-muted/20 p-3">
      <p role="status" aria-live="polite" className="text-xs font-medium">{t(label)}</p>
      {starting && !ready && status?.detail && status.phase !== "error" && (
        <p className="text-xs opacity-70">{status.detail}</p>
      )}
      <p className="text-xs opacity-70">{t("daqeModel.vegaSetupNote")}</p>
      {failed && <p role="alert" className="text-xs text-destructive">{failed}</p>}
      {ready ? (
        <button
          type="button" disabled={starting} onClick={() => void stopIfRequested()}
          className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
        >
          <Stop size={12} aria-hidden="true" /> {t("daqeDownload.stopLaya")}
        </button>
      ) : (
        <button
          type="button" disabled={starting || mismatch} onClick={() => void startIfRequested()}
          className="inline-flex items-center gap-1 rounded border border-primary/40 bg-primary/10 px-2 py-1 text-xs hover:bg-primary/20 disabled:opacity-50"
        >
          <DownloadSimple size={12} aria-hidden="true" /> {t("daqeModel.vegaStart")}
        </button>
      )}
    </section>
  );
}
