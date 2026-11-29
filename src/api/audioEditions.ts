/**
 * Audio Editions API
 * 
 * Manages first-class Audio Edition manifests, semantic section generation,
 * source-to-audio anchor lookup, and voice audition preview.
 */

import { invokeCommand, isTauri, waitForBackendReady } from "../lib/tauri";
import type {
  AudioEdition,
  AudioEditionSection,
  AudioEditionAnchor,
  AudioEditionStatus,
  SectionGenerationStatus,
  AudioEditionSettings,
} from "../types/audioEdition";
import { getAdapter } from "./tts/registry";
import { isPaidTtsProvider, requestPaidConsent } from "../utils/aiBillingConsent";
import { t } from "../lib/i18n";
import { useSettingsStore } from "../stores/settingsStore";
import { getProviderSettings } from "../utils/ttsSettings";
import { resolveProviderKey } from "./tts/auth";
import { revokeOwnedObjectUrl } from "../diagnostics/ownedObjectUrl";

// In-memory fallback for browser / mock mode
const browserEditionStore = new Map<string, AudioEdition>();
const browserSectionStore = new Map<string, AudioEditionSection[]>();
const browserAnchorStore = new Map<string, AudioEditionAnchor[]>();
const browserPocketSources = new Map<string, Record<string, string>>();

export async function createAudioEdition(
  edition: AudioEdition,
  sections: AudioEditionSection[] = [],
  sourceTexts?: Record<string, string>,
): Promise<AudioEdition> {
  if (!isTauri()) {
    browserEditionStore.set(edition.id, { ...edition, sections });
    browserSectionStore.set(edition.id, [...sections]);
    if (sourceTexts) browserPocketSources.set(edition.id, { ...sourceTexts });
    return { ...edition, sections };
  }

  return await invokeCommand<AudioEdition>("create_audio_edition", {
    edition: {
      ...edition,
      generationSettings: typeof edition.generationSettings === "object" && edition.generationSettings !== null
        ? JSON.stringify(edition.generationSettings)
        : edition.generationSettings,
    },
    sections,
    sourceTexts,
  });
}

export async function getPocketAudioEditionSource(editionId: string): Promise<Record<string, string>> {
  if (!isTauri()) return { ...browserPocketSources.get(editionId) };
  return invokeCommand("get_pocket_audio_edition_source", { editionId });
}

export async function publishPocketAudioEditionSection(sectionId: string, audio: ArrayBuffer): Promise<void> {
  await waitForBackendReady();
  const { invoke } = await import("@tauri-apps/api/core");
  try {
    await invoke("publish_pocket_audio_edition_section", audio, {
      headers: { "x-plethora-section": sectionId },
    });
  } catch (error) {
    const detail = typeof error === "object" && error !== null && "message" in error
      ? String(error.message)
      : String(error);
    throw new Error(detail);
  }
}

export async function exportPocketAudioEdition(editionId: string, title: string): Promise<boolean> {
  const { save } = await import("@tauri-apps/plugin-dialog");
  const name = title.replace(/[<>:"/\\|?*]/g, "-").trim() || "Audio Edition";
  const destination = await save({
    title: "Export Audio Edition",
    defaultPath: `${name}.zip`,
    filters: [{ name: "Audio Edition ZIP", extensions: ["zip"] }],
  });
  if (!destination) return false;
  await invokeCommand("export_pocket_audio_edition", { editionId, destination });
  return true;
}

export async function getAudioEdition(id: string): Promise<AudioEdition | null> {
  if (!isTauri()) {
    const ed = browserEditionStore.get(id);
    if (!ed) return null;
    return { ...ed, sections: browserSectionStore.get(id) || [] };
  }

  return await invokeCommand<AudioEdition | null>("get_audio_edition", { id });
}

export async function getAudioEditionByDocument(documentId: string): Promise<AudioEdition | null> {
  if (!isTauri()) {
    for (const ed of browserEditionStore.values()) {
      if (ed.sourceDocumentId === documentId) {
        return { ...ed, sections: browserSectionStore.get(ed.id) || [] };
      }
    }
    return null;
  }

  return await invokeCommand<AudioEdition | null>("get_audio_edition_by_document", {
    documentId,
  });
}

export async function listAudioEditions(): Promise<AudioEdition[]> {
  if (!isTauri()) {
    return Array.from(browserEditionStore.values()).map(ed => ({
      ...ed,
      sections: browserSectionStore.get(ed.id) || [],
    }));
  }

  return await invokeCommand<AudioEdition[]>("list_audio_editions");
}

export async function updateAudioEditionStatus(
  id: string,
  status: AudioEditionStatus,
  totalDurationSec?: number
): Promise<void> {
  if (!isTauri()) {
    const ed = browserEditionStore.get(id);
    if (ed) {
      ed.status = status;
      if (totalDurationSec !== undefined) ed.totalDurationSec = totalDurationSec;
      ed.updatedAt = Date.now();
    }
    return;
  }

  await invokeCommand<void>("update_audio_edition_status", {
    id,
    status,
    totalDurationSec,
  });
}

export async function deleteAudioEdition(id: string): Promise<void> {
  const { notifyAudioSourceDeleting } = await import("../services/audio/audioDeletionHook");
  await notifyAudioSourceDeleting(
    (key, item) => (key.kind === "audio_edition" && key.sourceId === id) || item?.editionId === id,
  );
  // Capture the edition's section ids before deletion so their live audio
  // URLs can be revoked afterwards (task 5.2). Dynamic import: the edition
  // generation store imports this module, so a static edge would cycle.
  let sectionIds: string[] = [];
  try {
    sectionIds = (await getAudioEditionSections(id)).map((s) => s.id);
  } catch {
    /* already gone */
  }
  if (!isTauri()) {
    browserEditionStore.delete(id);
    browserSectionStore.delete(id);
    browserPocketSources.delete(id);
  } else {
    await invokeCommand<void>("delete_audio_edition", { id });
  }
  try {
    const { revokeSectionAudioUrls } = await import("../stores/audioEditionGenerationStore");
    revokeSectionAudioUrls(sectionIds);
  } catch {
    /* store not loaded — nothing is pinned */
  }
}

export async function getAudioEditionSection(id: string): Promise<AudioEditionSection | null> {
  if (!isTauri()) {
    for (const sections of browserSectionStore.values()) {
      const found = sections.find(s => s.id === id);
      if (found) return found;
    }
    return null;
  }

  return await invokeCommand<AudioEditionSection | null>("get_audio_edition_section", { id });
}

export async function getAudioEditionSections(editionId: string): Promise<AudioEditionSection[]> {
  if (!isTauri()) {
    return browserSectionStore.get(editionId) || [];
  }

  return await invokeCommand<AudioEditionSection[]>("get_audio_edition_sections", {
    editionId,
  });
}

export async function updateAudioEditionSectionStatus(
  id: string,
  generationStatus: SectionGenerationStatus,
  audioFilePath?: string,
  durationSec?: number,
  failureReason?: string
): Promise<void> {
  if (!isTauri()) {
    for (const sections of browserSectionStore.values()) {
      const found = sections.find(s => s.id === id);
      if (found) {
        found.generationStatus = generationStatus;
        if (audioFilePath) found.audioFilePath = audioFilePath;
        if (durationSec !== undefined && durationSec > 0) found.durationSec = durationSec;
        if (failureReason !== undefined) found.failureReason = failureReason;
        found.updatedAt = Date.now();
      }
    }
    return;
  }

  await invokeCommand<void>("update_audio_edition_section_status", {
    id,
    generationStatus,
    audioFilePath,
    durationSec,
    failureReason,
  });
}

export async function saveAudioEditionAnchors(
  sectionId: string,
  anchors: AudioEditionAnchor[]
): Promise<void> {
  if (!isTauri()) {
    browserAnchorStore.set(sectionId, anchors);
    return;
  }

  await invokeCommand<void>("save_audio_edition_anchors", {
    sectionId,
    anchors,
  });
}

export async function getAudioEditionAnchors(sectionId: string): Promise<AudioEditionAnchor[]> {
  if (!isTauri()) {
    return browserAnchorStore.get(sectionId) || [];
  }

  return await invokeCommand<AudioEditionAnchor[]>("get_audio_edition_anchors", {
    sectionId,
  });
}

export async function getAnchorsForEdition(editionId: string): Promise<AudioEditionAnchor[]> {
  if (!isTauri()) {
    const sections = browserSectionStore.get(editionId) || [];
    const allAnchors: AudioEditionAnchor[] = [];
    for (const s of sections) {
      const anchors = browserAnchorStore.get(s.id) || [];
      allAnchors.push(...anchors);
    }
    return allAnchors;
  }

  return await invokeCommand<AudioEditionAnchor[]>("get_anchors_for_edition", {
    editionId,
  });
}

export async function findAnchorByAudioTime(
  sectionId: string,
  timestampSec: number
): Promise<AudioEditionAnchor | null> {
  if (!isTauri()) {
    const anchors = browserAnchorStore.get(sectionId) || [];
    return anchors.find(a => timestampSec >= a.audioStartSec && timestampSec <= a.audioEndSec) || null;
  }

  return await invokeCommand<AudioEditionAnchor | null>("find_anchor_by_audio_time", {
    sectionId,
    timestampSec,
  });
}

export async function findAnchorBySource(
  editionId: string,
  sourceAnchor: string
): Promise<AudioEditionAnchor | null> {
  if (!isTauri()) {
    const sections = browserSectionStore.get(editionId) || [];
    for (const s of sections) {
      const anchors = browserAnchorStore.get(s.id) || [];
      const found = anchors.find(a => 
        a.sourceStartAnchor === sourceAnchor ||
        a.sourceEndAnchor === sourceAnchor ||
        (sourceAnchor >= a.sourceStartAnchor && sourceAnchor <= a.sourceEndAnchor)
      );
      if (found) return found;
    }
    return null;
  }

  return await invokeCommand<AudioEditionAnchor | null>("find_anchor_by_source", {
    editionId,
    sourceAnchor,
  });
}

/**
 * Audition a short voice preview directly from sample text.
 * Synthesizes 3-5 seconds of speech using the requested provider & voice.
 */
export async function auditionVoicePreview(
  text: string,
  providerId: string,
  modelId: string,
  voiceId: string,
  settings?: AudioEditionSettings,
  signal?: AbortSignal
): Promise<Blob> {
  const adapter = getAdapter(providerId);
  if (!adapter) {
    throw new Error(`TTS provider adapter '${providerId}' is not registered or supported.`);
  }

  // Paid/cloud gate (ai-billing-safety #14): an audition is a billable
  // synthesis for paid providers. Ask for consent first; a denial throws a
  // clear error the dialog surfaces (no request is sent).
  if (isPaidTtsProvider(providerId)) {
    const consent = await requestPaidConsent({
      kind: "tts",
      provider: providerId,
      model: modelId,
      label: adapter.label,
    });
    if (!consent) {
      throw new Error(t("paid.auditionConsentRequired", { label: adapter.label }));
    }
  }

  const appSettings = useSettingsStore.getState().settings;
  const tts = appSettings?.tts || ({} as any);
  const config = getProviderSettings(tts, providerId);
  const resolvedKey = adapter?.auth ? resolveProviderKey(adapter, appSettings) : { key: "" };

  const sample = text.trim().slice(0, 200) || "This is an audition of the selected voice for your audio edition.";
  const result = await adapter.synthesize(
    {
      settings: appSettings,
      tts: { ...tts },
      config: {
        ...config,
        modelId,
        speed: settings?.speed || 1.0,
      } as any,
      apiKey: resolvedKey.key || undefined,
      borrowedFrom: resolvedKey.source,
    },
    {
      text: sample,
      signal,
      language: settings?.language,
      voice: voiceId,
      ...(providerId === "pocket" && {
        voiceProfile: tts.voiceProfiles.find((profile) =>
          profile.provider === "pocket" && (profile.id === voiceId || profile.voice === voiceId)
        ),
      }),
      model: modelId,
      speed: settings?.speed || 1.0,
      instructions: settings?.instructions,
      responseFormat: (settings?.responseFormat as "mp3" | "opus" | "aac" | "wav") || "mp3",
    }
  );

  try {
    signal?.throwIfAborted();
    if (result.audioData) {
      return new Blob([result.audioData], { type: result.mimeType || "audio/mp3" });
    }
    if (result.audioUrl) {
      const res = await fetch(result.audioUrl, { signal });
      if (!res.ok) throw new Error("Could not read preview audio.");
      return await res.blob();
    }
    throw new Error("No audio returned from provider audition.");
  } finally {
    revokeOwnedObjectUrl(result.audioUrl);
  }
}
