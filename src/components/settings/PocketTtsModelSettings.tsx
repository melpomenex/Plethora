import { useEffect, useRef, useState } from "react";
import {
  cancelPocketTTSInstall,
  downloadPocketModel,
  getPocketModelStatus,
  onPocketTTSInstallFinished,
  onPocketTTSInstallProgress,
  removePocketModel,
  type PocketTTSInstallFinished,
  type PocketTTSInstallProgress,
  type PocketTTSModelStatus,
  type PocketTTSStatus,
} from "../../api/pocketTts";
import {
  getPocketLanguage,
  getPocketModel,
  getPocketModelForPreset,
  getPocketVoice,
  POCKET_LANGUAGES,
  POCKET_MODEL_LICENSE,
  POCKET_MODELS,
  recommendPocketQuality,
  type PocketQualityPreset,
  type PocketQuantization,
} from "../../api/tts/pocketCatalog";
import { useI18n } from "../../lib/i18n";
import type { TTSProviderSettings } from "../../utils/ttsSettings";
import { SettingsSearchTarget } from "./search/SettingsSearchNavigation";

const QUALITY_PRESETS: PocketQualityPreset[] = ["automatic", "high", "balanced", "fast", "ultra-light", "custom"];
const QUANTIZATION_MODES: PocketQuantization[] = ["auto", "standard", "int8"];
const selectClass = "min-h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-primary";
const buttonClass = "min-h-10 rounded-lg border border-border px-3 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50";

function formatStorage(bytes: number, locale: string): string {
  const mib = bytes / (1024 * 1024);
  const gib = mib >= 1024;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: gib ? "gigabyte" : "megabyte",
    maximumFractionDigits: gib ? 1 : 0,
  }).format(gib ? mib / 1024 : mib);
}

interface ModelDownload {
  id?: string;
  model: string;
  earlyProgress?: PocketTTSInstallProgress;
  earlyFinish?: PocketTTSInstallFinished;
}

interface PocketTtsModelSettingsProps {
  config: TTSProviderSettings;
  runtime: PocketTTSStatus;
  onChange: (patch: Partial<TTSProviderSettings>) => void;
}

export function PocketTtsModelSettings({ config, runtime, onChange }: PocketTtsModelSettingsProps) {
  const { locale, t } = useI18n();
  const model = getPocketModel(config.modelId);
  const language = getPocketLanguage(config.language);
  const [status, setStatus] = useState<PocketTTSModelStatus>();
  const [progress, setProgress] = useState<PocketTTSInstallProgress>();
  const [downloading, setDownloading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const download = useRef<ModelDownload | undefined>(undefined);
  const modelId = model?.id;
  const localReady = runtime.source === "native" && runtime.state === "installed";

  useEffect(() => {
    setStatus(undefined);
    setConfirmRemove(false);
    setError("");
  }, [modelId]);

  useEffect(() => {
    if (!modelId || !localReady) return;
    let disposed = false;
    void getPocketModelStatus(modelId).then(
      (result) => { if (!disposed) setStatus(result); },
      (error: unknown) => { if (!disposed) setError(String(error)); },
    );
    return () => { disposed = true; };
  }, [modelId, localReady, refresh]);

  const finish = (event: PocketTTSInstallFinished) => {
    download.current = undefined;
    setDownloading(false);
    setProgress(undefined);
    if (!event.ok && !event.cancelled) setError(event.message);
    setRefresh((value) => value + 1);
  };

  useEffect(() => {
    let disposed = false;
    const unlisteners: Array<() => void> = [];
    const register = (subscription: Promise<() => void>) => {
      void subscription.then((unlisten) => {
        if (disposed) unlisten();
        else unlisteners.push(unlisten);
      }).catch(() => undefined);
    };
    register(onPocketTTSInstallProgress((event) => {
      const current = download.current;
      if (disposed || !current || !event.id.startsWith("pocket-model-")) return;
      if (current.id === event.id) setProgress(event);
      else if (!current.id) current.earlyProgress = event;
    }));
    register(onPocketTTSInstallFinished((event) => {
      const current = download.current;
      if (disposed || !current || !event.id.startsWith("pocket-model-")) return;
      if (current.id === event.id) finish(event);
      else if (!current.id) current.earlyFinish = event;
    }));
    return () => {
      disposed = true;
      for (const unlisten of unlisteners) unlisten();
    };
  }, []);

  const beginDownload = async () => {
    if (!model || download.current) return;
    const current: ModelDownload = { model: model.id };
    download.current = current;
    setDownloading(true);
    setConfirmRemove(false);
    setError("");
    try {
      current.id = await downloadPocketModel(current.model, getPocketVoice(config.voiceId)?.id);
      if (current.earlyProgress?.id === current.id) setProgress(current.earlyProgress);
      if (current.earlyFinish?.id === current.id) finish(current.earlyFinish);
    } catch (error) {
      download.current = undefined;
      setDownloading(false);
      setError(String(error));
    }
  };

  const removeModel = async () => {
    if (!model) return;
    setRemoving(true);
    setConfirmRemove(false);
    setError("");
    try {
      await removePocketModel(model.id);
      setRefresh((value) => value + 1);
    } catch (error) {
      setError(String(error));
    } finally {
      setRemoving(false);
    }
  };

  const modelLanguage = language?.id ?? model?.language;
  const languageLabels = new Intl.DisplayNames(locale, { type: "language" });
  const deviceRecommendation = recommendPocketQuality(
    runtime.cpu_threads ?? navigator.hardwareConcurrency ?? 8,
    runtime.memory_bytes ? runtime.memory_bytes / 1024 ** 3 : undefined,
  );
  const applyPreset = (preset: PocketQualityPreset, languageTag: string | undefined) =>
    getPocketModelForPreset(languageTag, preset === "automatic" ? deviceRecommendation : preset);

  return (
    <div className="space-y-3 border-t border-border pt-4 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <SettingsSearchTarget id="tts.pocketLanguage" label={t("settings.ttsPocketLanguage")}>
            <span className="font-medium">{t("settings.ttsPocketLanguage")}</span>
          </SettingsSearchTarget>
          <select className={selectClass} disabled={downloading || removing} value={config.language} onChange={(event) => {
            const nextLanguage = getPocketLanguage(event.target.value);
            const nextModel = nextLanguage && model?.language !== nextLanguage.id
              ? applyPreset(config.pocketQuality ?? "custom", nextLanguage.id)
              : model;
            onChange({ language: nextLanguage?.id ?? "auto", modelId: nextModel?.id ?? config.modelId });
          }}>
            <option value="auto">{t("settings.ttsPocketDocumentLanguage")}</option>
            {POCKET_LANGUAGES.map((item) => <option key={item.id} value={item.id}>{languageLabels.of(item.id) ?? item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1">
          <SettingsSearchTarget id="tts.pocketQuality" label={t("settings.ttsPocketQuality")}>
            <span className="font-medium">{t("settings.ttsPocketQuality")}</span>
          </SettingsSearchTarget>
          <select className={selectClass} disabled={downloading || removing} value={config.pocketQuality ?? "custom"} onChange={(event) => {
            const pocketQuality = event.target.value as PocketQualityPreset;
            const next = pocketQuality === "custom" ? model : applyPreset(pocketQuality, modelLanguage);
            onChange({ pocketQuality, modelId: next?.id ?? config.modelId });
          }}>
            {QUALITY_PRESETS.filter((preset) => !modelLanguage || modelLanguage === "en" || !["balanced", "fast", "ultra-light"].includes(preset) || config.pocketQuality === preset).map((preset) => (
              <option key={preset} value={preset}>{t(`settings.ttsPocketQuality.${preset}`)}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block space-y-1">
        <SettingsSearchTarget id="tts.pocketModel" label={t("settings.ttsPocketModel")}>
          <span className="font-medium">{t("settings.ttsPocketModel")}</span>
        </SettingsSearchTarget>
        <select className={selectClass} disabled={downloading || removing} value={config.modelId} onChange={(event) => {
          const next = getPocketModel(event.target.value);
          if (next) onChange({ modelId: next.id, pocketQuality: "custom" });
        }}>
          {!model && <option value={config.modelId}>{config.modelId}</option>}
          {POCKET_LANGUAGES.filter((item) => !language || item.id === language.id).map((item) => (
            <optgroup key={item.id} label={languageLabels.of(item.id) ?? item.name}>
              {POCKET_MODELS.filter((candidate) => candidate.language === item.id).map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}{candidate.experimental ? ` · ${t("settings.ttsPocketExperimental")}` : ""}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {model && (
        <SettingsSearchTarget id="tts.pocketStorage" label={t("settings.ttsPocketStorage")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium">{t("settings.ttsPocketStorage")}</p>
              <p className="text-xs text-muted-foreground" role="status">
                {status?.model === model.id && status.installed
                  ? t("settings.ttsPocketInstalledModel", { size: formatStorage(status.bytes, locale) })
                  : t("settings.ttsPocketModelDownloadSize", { size: formatStorage(status?.total_bytes ?? model.weight.bytes + model.tokenizer.bytes, locale) })}
                {" · "}<a className="underline" href={POCKET_MODEL_LICENSE.url} target="_blank" rel="noreferrer">{POCKET_MODEL_LICENSE.name}</a>
              </p>
            </div>
            {localReady && <div className="flex flex-wrap gap-2">
              {downloading ? (
                <button type="button" className={buttonClass} onClick={() => { void cancelPocketTTSInstall().catch((cause) => setError(String(cause))); }}>
                  {t("settings.ttsPocketCancelInstall")}
                </button>
              ) : (
                <>
                  <button type="button" className={buttonClass} disabled={removing || !status} onClick={() => void beginDownload()}>
                    {t(status?.installed ? "settings.ttsPocketVerifyModel" : "settings.ttsPocketDownloadModel")}
                  </button>
                  {(status?.bytes ?? 0) > 0 && <button type="button" className={`${buttonClass} text-destructive`} disabled={removing} onClick={() => setConfirmRemove(true)}>
                    {t("settings.ttsPocketRemoveModel")}
                  </button>}
                </>
              )}
            </div>}
          </div>
          {confirmRemove && <div className="mt-2 flex flex-wrap items-center gap-2">
            <span>{t("settings.ttsPocketConfirmRemoveModel", { name: model.name })}</span>
            <button type="button" className={`${buttonClass} text-destructive`} onClick={() => void removeModel()}>{t("settings.ttsPocketRemove")}</button>
            <button type="button" className={buttonClass} onClick={() => setConfirmRemove(false)}>{t("settings.ttsPocketCancelInstall")}</button>
          </div>}
          {downloading && <progress
            className="mt-2 block w-full"
            max={progress?.total || undefined}
            value={progress?.total ? progress.received : undefined}
            aria-label={t("settings.ttsPocketDownloadModel")}
          />}
        </SettingsSearchTarget>
      )}
      {error && <p className="break-words text-sm text-destructive" role="alert">{error}</p>}
      <details className="border-t border-border pt-2">
        <SettingsSearchTarget id="tts.pocketInference" label={t("settings.ttsPocketInference")} className="sr-only">
          {t("settings.ttsPocketInference")}
        </SettingsSearchTarget>
        <summary className="cursor-pointer py-2 font-medium focus-visible:ring-2 focus-visible:ring-primary">{t("settings.ttsPocketInference")}</summary>
        <div className="grid gap-3 pt-2 sm:grid-cols-2">
          <label className="space-y-1">
            <span>{t("settings.ttsPocketQuantization")}</span>
            <select className={selectClass} value={config.pocketQuantization ?? "auto"} onChange={(event) => onChange({ pocketQuantization: event.target.value as PocketQuantization })}>
              {QUANTIZATION_MODES.map((mode) => <option key={mode} value={mode}>{t(`settings.ttsPocketQuantization.${mode}`)}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span>{t("settings.ttsPocketThreads")}</span>
            <input type="number" min={1} max={64} placeholder={t("settings.ttsPocketQuality.automatic")} className={selectClass}
              value={config.pocketThreads ?? ""}
              onChange={(event) => onChange({ pocketThreads: event.target.valueAsNumber || undefined })} />
          </label>
        </div>
      </details>
    </div>
  );
}
