import { useEffect, useRef, useState } from "react";
import {
  deletePocketVoice,
  generatePocketSpeech,
  importPocketVoice,
  listPocketCustomVoices,
  previewPocketReference,
  renamePocketVoice,
  type PocketCustomVoice,
} from "../../api/pocketTts";
import { getPocketLanguage, getPocketModel, getPocketPreviewText, POCKET_LANGUAGES } from "../../api/tts/pocketCatalog";
import { useI18n } from "../../lib/i18n";
import { openFilePicker } from "../../lib/tauri";
import { SettingsSearchTarget } from "./search/SettingsSearchNavigation";

const buttonClass = "min-h-10 rounded-lg border border-border px-3 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50";
const inputClass = "min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-primary";

interface PocketTtsVoiceProfilesProps {
  modelId: string;
  nativeReady: boolean;
  onSelect: (voice: PocketCustomVoice) => void;
  onSave: (voice: PocketCustomVoice) => void;
  onDelete: (id: string) => void;
}

export function PocketTtsVoiceProfiles({ modelId, nativeReady, onSelect, onSave, onDelete }: PocketTtsVoiceProfilesProps) {
  const { locale, t } = useI18n();
  const model = getPocketModel(modelId);
  const details = useRef<HTMLDetailsElement>(null);
  const [voices, setVoices] = useState<PocketCustomVoice[]>([]);
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("");
  const [recording, setRecording] = useState<{ path: string; url: string }>();
  const [weights, setWeights] = useState<string>();
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [rename, setRename] = useState<{ id: string; name: string }>();
  const [confirmDelete, setConfirmDelete] = useState<string>();
  const [preview, setPreview] = useState<{ id: string; url?: string }>();
  const previewController = useRef<AbortController | undefined>(undefined);
  const importController = useRef<AbortController | undefined>(undefined);
  const voiceLanguage = language || model?.language || "en";
  const languageNames = new Intl.DisplayNames(locale, { type: "language" });

  useEffect(() => {
    let disposed = false;
    if (nativeReady) {
      void listPocketCustomVoices().then(
        (profiles) => { if (!disposed) setVoices(profiles); },
        (cause) => { if (!disposed) setError(String(cause)); },
      );
    }
    return () => {
      disposed = true;
      previewController.current?.abort();
      importController.current?.abort();
    };
  }, [nativeReady]);

  useEffect(() => { setWeights(undefined); }, [modelId]);

  const chooseRecording = async () => {
    setError("");
    try {
      const [path] = (await openFilePicker({ title: t("settings.ttsPocketChooseRecording"), filters: [{ name: "WAV", extensions: ["wav"] }] })) ?? [];
      if (!path) return;
      setRecording(undefined);
      setConsent(false);
      const url = await previewPocketReference(path);
      setRecording({ path, url });
    } catch (cause) {
      setError(String(cause));
    }
  };

  const chooseWeights = async () => {
    setError("");
    try {
      const [path] = (await openFilePicker({ title: t("settings.ttsPocketChooseWeights"), filters: [{ name: "Safetensors", extensions: ["safetensors"] }] })) ?? [];
      if (path) setWeights(path);
    } catch (cause) {
      setError(String(cause));
    }
  };

  const createVoice = async () => {
    if (!recording || !model || !name.trim() || !consent || saving) return;
    setError("");
    setSaving(true);
    const controller = new AbortController();
    importController.current = controller;
    try {
      const voice = await importPocketVoice({ path: recording.path, name: name.trim(), language: voiceLanguage, model: model.id, consent, weightsPath: weights }, controller.signal);
      setVoices((previous) => [...previous, voice]);
      onSave(voice);
      setName("");
      setRecording(undefined);
      setConsent(false);
    } catch (cause) {
      if (!controller.signal.aborted) setError(String(cause));
    } finally {
      importController.current = undefined;
      setSaving(false);
    }
  };

  const stopPreview = () => {
    previewController.current?.abort();
    previewController.current = undefined;
    setPreview(undefined);
  };

  const previewVoice = async (voice: PocketCustomVoice) => {
    stopPreview();
    setError("");
    const controller = new AbortController();
    previewController.current = controller;
    setPreview({ id: voice.id });
    try {
      const result = await generatePocketSpeech({
        model: voice.model,
        voice: voice.id,
        text: getPocketPreviewText(getPocketModel(voice.model)?.language ?? voice.language),
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setPreview({ id: voice.id, url: result.audioUrl });
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(String(cause));
        setPreview(undefined);
      }
    }
  };

  const saveName = async (voice: PocketCustomVoice) => {
    const nextName = rename?.name.trim();
    if (!nextName) return;
    setSaving(true);
    setError("");
    try {
      await renamePocketVoice(voice.id, nextName);
      const updated = { ...voice, name: nextName };
      setVoices((previous) => previous.map((item) => item.id === voice.id ? updated : item));
      onSave(updated);
      setRename(undefined);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setSaving(false);
    }
  };

  const deleteVoice = async (voice: PocketCustomVoice) => {
    if (preview?.id === voice.id) stopPreview();
    setSaving(true);
    setError("");
    try {
      await deletePocketVoice(voice.id);
      setVoices((previous) => previous.filter((item) => item.id !== voice.id));
      onDelete(voice.id);
      setConfirmDelete(undefined);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsSearchTarget id="tts.pocketCustomVoices" label={t("settings.ttsPocketCustomVoices")} reveal={() => { if (details.current) details.current.open = true; }}>
      <details ref={details} className="border-t border-border pt-2">
        <summary className="cursor-pointer py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-primary">{t("settings.ttsPocketCustomVoices")}</summary>
        {!nativeReady && <p className="pb-2 text-sm text-muted-foreground">{t("settings.ttsPocketVoiceRequiresNative")}</p>}
        {nativeReady && <div className="space-y-4 pb-2 pt-1 text-sm">
          {voices.map((voice) => {
            const voiceModel = getPocketModel(voice.model);
            const compatible = voice.model === model?.id && voice.revision === model.revision;
            return <div key={voice.id} className="space-y-2 border-b border-border pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words font-medium">{voice.name}</p>
                  <p className="text-xs text-muted-foreground">{languageNames.of(getPocketLanguage(voice.language)?.id ?? "en")} · {compatible ? voiceModel?.name : t("settings.ttsPocketVoiceUnavailableModel", { model: voiceModel?.name ?? voice.model })}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={buttonClass} disabled={!compatible || saving} onClick={() => onSelect(voice)}>{t("settings.ttsPocketUseVoice")}</button>
                  <button type="button" className={buttonClass} disabled={saving} onClick={() => preview?.id === voice.id ? stopPreview() : void previewVoice(voice)}>{t(preview?.id === voice.id ? "settings.ttsPocketStopPreview" : "settings.ttsPocketPreview")}</button>
                  <button type="button" className={buttonClass} disabled={saving} onClick={() => setRename({ id: voice.id, name: voice.name })}>{t("settings.ttsPocketRenameVoice")}</button>
                  <button type="button" className={`${buttonClass} text-destructive`} disabled={saving} onClick={() => setConfirmDelete(voice.id)}>{t("settings.ttsPocketDeleteVoice")}</button>
                </div>
              </div>
              {preview?.id === voice.id && preview.url && <audio controls autoPlay className="w-full" src={preview.url} aria-label={voice.name} />}
              {rename?.id === voice.id && <div className="flex items-center gap-2">
                <input className={inputClass} aria-label={t("settings.ttsPocketVoiceName")} maxLength={80} value={rename.name} onChange={(event) => setRename({ id: voice.id, name: event.target.value })} />
                <button type="button" className={buttonClass} disabled={saving || !rename.name.trim()} onClick={() => void saveName(voice)}>{t("settings.ttsPocketRenameVoice")}</button>
                <button type="button" className={buttonClass} onClick={() => setRename(undefined)}>{t("settings.ttsPocketCancelInstall")}</button>
              </div>}
              {confirmDelete === voice.id && <div className="flex flex-wrap items-center gap-2">
                <span>{t("settings.ttsPocketConfirmDeleteVoice", { name: voice.name })}</span>
                <button type="button" className={`${buttonClass} text-destructive`} disabled={saving} onClick={() => void deleteVoice(voice)}>{t("settings.ttsPocketDeleteVoice")}</button>
                <button type="button" className={buttonClass} onClick={() => setConfirmDelete(undefined)}>{t("settings.ttsPocketCancelInstall")}</button>
              </div>}
            </div>;
          })}
          {model && <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void createVoice(); }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1"><span>{t("settings.ttsPocketVoiceName")}</span>
                <input className={inputClass} maxLength={80} required value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label className="space-y-1"><span>{t("settings.ttsLanguage")}</span>
                <select className={inputClass} value={voiceLanguage} onChange={(event) => setLanguage(event.target.value)}>
                  {POCKET_LANGUAGES.map((item) => <option key={item.id} value={item.id}>{languageNames.of(item.id) ?? item.name}</option>)}
                </select>
              </label>
            </div>
            <div className="space-y-2">
              <button className={buttonClass} type="button" disabled={saving} onClick={() => void chooseRecording()}>{t("settings.ttsPocketChooseRecording")}</button>
              <p className="text-xs text-muted-foreground">{t("settings.ttsPocketRecordingLimits")}</p>
              {recording && <audio controls className="w-full" src={recording.url} aria-label={t("settings.ttsPocketReferenceRecording")} />}
            </div>
            <div className="space-y-1">
              <p className="font-medium">{t("settings.ttsPocketCloningWeights")}</p>
              <p className="text-muted-foreground">{t("settings.ttsPocketCloningWeightsNote", { model: model.name })}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button className={buttonClass} type="button" disabled={saving} onClick={() => void chooseWeights()}>{t("settings.ttsPocketChooseWeights")}</button>
                <a href={model.voiceCloningWeights.url} target="_blank" rel="noreferrer" className="text-primary underline">{t("settings.ttsPocketGetCloningWeights")}</a>
              </div>
              {weights && <p className="break-all text-xs text-muted-foreground">{weights.split(/[\\/]/).at(-1)}</p>}
            </div>
            <label className="flex min-h-10 items-center gap-2">
              <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
              <span>{t("settings.ttsPocketCloneConsent")}</span>
            </label>
            <button className={buttonClass} type="submit" disabled={saving || !recording || !consent || !name.trim()}>
              {t(saving ? "settings.ttsPocketImportingVoice" : "settings.ttsPocketImportVoice")}
            </button>
            {saving && importController.current && <button type="button" className={`${buttonClass} ml-2`} onClick={() => importController.current?.abort()}>{t("settings.ttsPocketCancelInstall")}</button>}
          </form>}
        </div>}
        {error && <p className="break-words pb-2 text-sm text-destructive" role="alert">{error}</p>}
      </details>
    </SettingsSearchTarget>
  );
}
