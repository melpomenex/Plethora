import { DownloadSimple, Stop } from "@phosphor-icons/react";
import { isManagedQwenReady } from "../../api/layaRuntime";
import { useLayaServerStatus } from "../../hooks/useLayaServerStatus";
import { QWEN_RERANK_PROVIDER_ID } from "../../lib/daqe/decisionModelOptions";
import { clearDecisionObservation } from "../../lib/daqe/decisionModelProbe";
import { useI18n } from "../../lib/i18n";
import { useSettingsStore } from "../../stores/settingsStore";

export function ManagedQwenSetup({ onReady }: { onReady?: () => void }) {
  const { t } = useI18n();
  const { status, starting, supported, error, start, stop } = useLayaServerStatus(true, "qwen");
  if (!supported) return null;
  const ready = isManagedQwenReady(status);
  const running = status?.phase === "running" && status.managed && status.variant === "qwen";
  const failed = error ?? (status?.phase === "error" ? status.detail : null);
  const label = ready ? (status?.device === "cpu" ? "daqeModel.qwenCpuReady" : "daqeModel.qwenGpuReady")
    : starting ? "daqeModel.qwenLoading" : "daqeModel.qwenStopped";

  async function startIfRequested() {
    const result = await start({ selectProvider: false });
    if (isManagedQwenReady(result) &&
        useSettingsStore.getState().settings.daqe.decisionModelProviderId === QWEN_RERANK_PROVIDER_ID) {
      onReady?.();
    }
  }

  async function stopIfRequested() {
    const result = await stop();
    if (result?.phase === "stopped" &&
        useSettingsStore.getState().settings.daqe.decisionModelProviderId === QWEN_RERANK_PROVIDER_ID) {
      clearDecisionObservation();
      onReady?.();
    }
  }

  return (
    <section className="space-y-2 rounded-md border border-border bg-muted/20 p-3">
      <div role="status" aria-live="polite" className="space-y-1 text-xs">
        <p className="font-medium">{t(label)}</p>
        {ready && status?.device === "cpu" && (
          <p className="text-amber-700 dark:text-amber-300">{t("daqeModel.qwenCpuWarning")}</p>
        )}
        {starting && !failed && status?.detail && <p className="opacity-70">{status.detail}</p>}
      </div>
      <p className="text-xs opacity-70">{t("daqeModel.qwenSetup")}</p>
      {failed && <p role="alert" className="text-xs text-destructive">{failed}</p>}
      {running ? (
        <button type="button" disabled={starting} onClick={() => void stopIfRequested()}
          className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50">
          <Stop size={12} aria-hidden="true" /> {t("common.stop")}
        </button>
      ) : (
        <button type="button" disabled={starting} onClick={() => void startIfRequested()}
          className="inline-flex items-center gap-1 rounded border border-primary/40 bg-primary/10 px-2 py-1 text-xs hover:bg-primary/20 disabled:opacity-50">
          <DownloadSimple size={12} aria-hidden="true" /> {t("daqeModel.vegaStart")}
        </button>
      )}
    </section>
  );
}
