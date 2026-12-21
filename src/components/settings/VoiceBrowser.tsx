import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { TTSProviderId, TTSVoiceInfo } from "../../api/tts/types";
import { requestPaidConsent } from "../../utils/aiBillingConsent";
import { t } from "../../lib/i18n";
import { useOverlayDismissal } from "../../hooks/useOverlayDismissal";
import { getPocketLanguage, getPocketVoice } from "../../api/tts/pocketCatalog";
import { parseKokoroVoicePrefix } from "../../api/tts/kokoroCatalog";
import { Star } from "@phosphor-icons/react";

export interface ParsedVoiceMetadata {
  language?: string;
  gender?: string;
  style?: string;
}

/** Conservative vendor-aware parsing; unknown identifiers intentionally stay untagged. */
export function parseVoiceMetadata(voice: Pick<TTSVoiceInfo, "id" | "language" | "gender" | "style" | "vendor">): ParsedVoiceMetadata {
  if (voice.language || voice.gender || voice.style) return { language: voice.language, gender: voice.gender, style: voice.style };
  const id = voice.id;
  const aura = id.match(/^aura-2-[^-]+-([a-z]{2}(?:-[A-Z]{2})?)$/);
  if (aura) return { language: aura[1] };
  const kokoro = parseKokoroVoicePrefix(id);
  if (kokoro) return { language: kokoro.language, gender: kokoro.gender, style: kokoro.accent };
  const underscoredLanguage = id.match(/^([a-z]{2}(?:-[A-Z]{2})?)_[^_]+(?:_([a-z-]+))?$/);
  if (underscoredLanguage) return { language: underscoredLanguage[1], style: underscoredLanguage[2] };
  const namespaced = id.match(/^([a-z]{2}(?:-[A-Z]{2})?)-[^:]+:/);
  if (namespaced) return { language: namespaced[1] };
  return {};
}

export interface VoiceBrowserProps {
  voices: TTSVoiceInfo[];
  currentVoiceId?: string;
  currentProvider?: TTSProviderId | string;
  favorites?: string[];
  recents?: string[];
  offline?: boolean;
  isBilled?: boolean;
  samplePhrase?: string;
  onSelect: (voice: TTSVoiceInfo) => void;
  onClose: () => void;
  onPreview?: (voice: TTSVoiceInfo, phrase: string) => Promise<void>;
  onStopPreview?: () => void;
  onToggleFavorite?: (voice: TTSVoiceInfo) => void;
}

function labelFor(voice: TTSVoiceInfo): string {
  return [voice.name, voice.id, voice.modelId, voice.vendor, voice.language, getPocketLanguage(voice.language)?.name].filter(Boolean).join(" ").toLowerCase();
}

export function VoiceBrowser({
  voices,
  currentVoiceId,
  currentProvider,
  favorites = [],
  recents = [],
  offline = false,
  isBilled = false,
  samplePhrase = "Welcome to Plethora. This is a voice preview.",
  onSelect,
  onClose,
  onPreview,
  onStopPreview,
  onToggleFavorite,
}: VoiceBrowserProps) {
  const [query, setQuery] = useState("");
  useOverlayDismissal(true, onClose);
  const [providerFilter, setProviderFilter] = useState("");
  const [vendorFilter, setVendorFilter] = useState("");
  const [languageFilter, setLanguageFilter] = useState("");
  const [genderFilter, setGenderFilter] = useState("");
  const [styleFilter, setStyleFilter] = useState("");
  const [visibleCount, setVisibleCount] = useState(80);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<Record<string, string>>({});
  const previewSequence = useRef(0);
  const currentRef = useRef<HTMLButtonElement | null>(null);

  const decorated = useMemo(() => voices.map((voice) => ({ voice, meta: parseVoiceMetadata(voice) })), [voices]);
  const options = useMemo(() => ({
    providers: [...new Set(voices.map((voice) => voice.provider))].sort(),
    vendors: [...new Set(voices.map((voice) => voice.vendor).filter(Boolean))].sort() as string[],
    languages: [...new Set(decorated.map(({ meta }) => meta.language).filter(Boolean))].sort() as string[],
    genders: [...new Set(decorated.map(({ meta }) => meta.gender).filter(Boolean))].sort() as string[],
    styles: [...new Set(decorated.map(({ meta }) => meta.style).filter(Boolean))].sort() as string[],
  }), [voices, decorated]);

  const filtered = useMemo(() => decorated.filter(({ voice, meta }) => {
    const haystack = labelFor(voice);
    return (!query.trim() || haystack.includes(query.trim().toLowerCase()))
      && (!providerFilter || voice.provider === providerFilter)
      && (!vendorFilter || voice.vendor === vendorFilter)
      && (!languageFilter || meta.language === languageFilter)
      && (!genderFilter || meta.gender === genderFilter)
      && (!styleFilter || meta.style === styleFilter);
  }), [decorated, query, providerFilter, vendorFilter, languageFilter, genderFilter, styleFilter]);

  const filteredVoices = filtered.map(({ voice }) => voice);
  const favoriteVoices = filteredVoices.filter((voice) => favorites.includes(voice.id));
  const unavailableFavorites = favorites.filter((id) => !voices.some((voice) => voice.id === id));
  const recentVoices = recents.map((id) => filteredVoices.find((voice) => voice.id === id)).filter((voice): voice is TTSVoiceInfo => Boolean(voice));
  const activeFilters = [query && `search “${query}”`, providerFilter && `provider ${providerFilter}`, vendorFilter && `vendor ${vendorFilter}`, languageFilter && `language ${languageFilter}`, genderFilter && `gender ${genderFilter}`, styleFilter && `style ${styleFilter}`].filter(Boolean) as string[];

  useEffect(() => {
    setVisibleCount(80);
    setTimeout(() => currentRef.current?.scrollIntoView({ block: "center" }), 0);
  }, [query, providerFilter, vendorFilter, languageFilter, genderFilter, styleFilter, currentVoiceId]);

  const clearFilters = () => {
    setQuery("");
    setProviderFilter("");
    setVendorFilter("");
    setLanguageFilter("");
    setGenderFilter("");
    setStyleFilter("");
  };

  const preview = async (voice: TTSVoiceInfo) => {
    if (!onPreview) return;
    const sequence = ++previewSequence.current;
    if (previewingId === voice.id && onStopPreview) {
      onStopPreview();
      setPreviewingId(null);
      return;
    }
    // Paid/cloud gate (ai-billing-safety #14): an audition is a billable
    // synthesis for paid providers. Consent persists via the flag — this
    // prompts at most once, never on every preview click.
    if (isBilled) {
      const label = voice.vendor || String(voice.provider) || "TTS provider";
      const consent = await requestPaidConsent({
        kind: "tts",
        provider: String(voice.provider || currentProvider || ""),
        model: voice.modelId,
        label,
      });
      if (sequence !== previewSequence.current) return;
      if (!consent) {
        setPreviewError((previous) => ({
          ...previous,
          [voice.id]: t("paid.voicePreviewBlocked", { label }),
        }));
        return;
      }
    }
    setPreviewingId(voice.id);
    setPreviewError((previous) => ({ ...previous, [voice.id]: "" }));
    try {
      await onPreview(voice, samplePhrase);
    } catch (error) {
      if (sequence === previewSequence.current) {
        setPreviewError((previous) => ({ ...previous, [voice.id]: error instanceof Error ? error.message : "Preview failed." }));
      }
    } finally {
      if (sequence === previewSequence.current) setPreviewingId(null);
    }
  };

  const renderVoice = (voice: TTSVoiceInfo) => {
    const metadata = parseVoiceMetadata(voice);
    const isCurrent = voice.id === currentVoiceId;
    const isFavorite = favorites.includes(voice.id);
    const isPreviewing = previewingId === voice.id;
    const pocketVoice = voice.provider === "pocket" ? getPocketVoice(voice.id) : undefined;
    return (
      <div
        key={`${voice.provider}:${voice.modelId}:${voice.id}`}
        className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border p-2 ${isCurrent ? "border-primary bg-primary/10" : "border-border"}`}
      >
        <button ref={isCurrent ? currentRef : undefined} type="button" onClick={() => onSelect(voice)} aria-pressed={isCurrent}
          className="min-w-0 flex-1 rounded-md px-2 py-1 text-left hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-primary">
          <span className="block truncate font-medium">{voice.name}</span>
          <span className="block text-xs text-muted-foreground">
            {voice.provider === "pocket"
              ? [getPocketLanguage(metadata.language)?.name ?? metadata.language, voice.kind === "cloned" && t("settings.ttsPocketCustomVoice")].filter(Boolean).join(" · ")
              : [voice.vendor || voice.provider, voice.modelId, metadata.language, metadata.gender, metadata.style].filter(Boolean).join(" · ")}
          </span>
        </button>
        <div className="flex items-center gap-1.5">
          {pocketVoice?.license && <a className="px-1 text-xs text-muted-foreground underline" href={pocketVoice.attributionUrl} target="_blank" rel="noreferrer" title={t("settings.ttsPocketVoiceAttribution")}>{pocketVoice.license}</a>}
          {onToggleFavorite && <button type="button" aria-pressed={isFavorite} aria-label={isFavorite ? "Remove favorite" : "Add favorite"} onClick={() => onToggleFavorite(voice)} className="grid min-h-10 min-w-10 place-items-center rounded-md border border-border hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"><Star className="h-4 w-4" weight={isFavorite ? "fill" : "regular"} /></button>}
          {onPreview && <button type="button" onClick={() => void preview(voice)} disabled={isPreviewing && !onStopPreview} className="min-h-10 rounded-md border border-border px-2 text-xs hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary">{isPreviewing ? t("settings.ttsPocketStopPreview") : t("settings.ttsPocketPreview")}</button>}
        </div>
        {previewError[voice.id] && <p className="basis-full px-2 text-xs text-destructive" role="alert">{previewError[voice.id]}</p>}
      </div>
    );
  };

  const shown = filteredVoices.slice(0, visibleCount);
  return createPortal(
    <div className="fixed inset-0 z-[var(--md-z-dialog)] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Voice browser">
      <div className="flex max-h-[min(90vh,52rem)] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl">
        <div className="shrink-0 space-y-3 border-b border-border p-4">
          <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><div><h2 className="text-lg font-semibold">Choose a voice</h2><p className="text-xs text-muted-foreground">Search by voice, model, or vendor.</p></div>{isBilled && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400" title={t("paid.badgeTooltip")}>{t("paid.badge")}</span>}</div><button type="button" onClick={onClose} className="rounded border border-border px-3 py-1.5 text-sm">Close</button></div>
          <div className="flex flex-wrap gap-2"><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search voices" placeholder="Search voices" className="min-w-0 flex-1 rounded border border-border bg-background px-3 py-2 text-sm" />
            {([["Provider", providerFilter, setProviderFilter, options.providers], ["Vendor", vendorFilter, setVendorFilter, options.vendors], ["Language", languageFilter, setLanguageFilter, options.languages], ["Gender", genderFilter, setGenderFilter, options.genders], ["Style", styleFilter, setStyleFilter, options.styles]] as const).filter(([label, , , values]) => currentProvider !== "pocket" || label === "Language" || values.length > 1).map(([label, value, setter, values]) => <select key={label} aria-label={label} value={value} onChange={(event) => setter(event.target.value)} className="rounded border border-border bg-background px-2 py-2 text-sm"><option value="">{label}</option>{values.map((item) => <option key={item} value={item}>{label === "Language" && currentProvider === "pocket" ? getPocketLanguage(item)?.name ?? item : item}</option>)}</select>)}
            {activeFilters.length > 0 && <button type="button" onClick={clearFilters} className="rounded border border-border px-2 py-2 text-sm">Clear filters</button>}
          </div>
          <div className="flex flex-wrap gap-1.5">{activeFilters.map((filter) => <span key={filter} className="rounded-full bg-muted px-2 py-1 text-xs">{filter}</span>)}{offline && <span className="rounded-full bg-amber-100 px-2 py-1 text-xs text-amber-900">Offline snapshot — may be out of date</span>}</div>
        </div>
        <div className="min-h-0 overflow-y-auto p-4" onScroll={(event) => { const element = event.currentTarget; if (element.scrollTop + element.clientHeight >= element.scrollHeight - 200) setVisibleCount((count) => Math.min(filteredVoices.length, count + 80)); }}>
          {filteredVoices.length === 0 ? <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No voices match {activeFilters.join(", ") || "the current criteria"}. <button type="button" onClick={clearFilters} className="text-primary underline">Clear them</button></div> : <div className="space-y-2">
            {(favoriteVoices.length > 0 || unavailableFavorites.length > 0) && <section><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Favorites</h3><div className="space-y-2">{favoriteVoices.map(renderVoice)}{unavailableFavorites.map((id) => <button key={id} type="button" disabled className="flex w-full items-center justify-between rounded-lg border border-dashed border-border p-3 text-left opacity-60"><span><span className="block font-medium">{id}</span><span className="text-xs text-muted-foreground">Unavailable in the current catalog</span></span><span className="text-xs">Unavailable</span></button>)}</div></section>}
            {recentVoices.length > 0 && <section><h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recents</h3><div className="space-y-2">{recentVoices.map(renderVoice)}</div></section>}
            <section><h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">All voices · {filteredVoices.length}</h3><div className="space-y-2">{shown.map(renderVoice)}</div></section>
          </div>}
        </div>
        {isBilled && <p className="shrink-0 border-t border-border px-4 py-2 text-xs text-muted-foreground">{t("settings.ttsPreviewCostDisclosure")}</p>}
      </div>
    </div>,
    document.body,
  );
}

export default VoiceBrowser;
