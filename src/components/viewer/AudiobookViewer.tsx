import { useSessionPlayback } from "../../lib/learning-runtime/useSessionSurface";
import { useActiveLearningSpan } from "../../lib/learning-runtime/useActiveLearningSpan";
import { captureSessionAudio } from "../../lib/learning-runtime/sessionMedia";
import { useTabId as useSessionAudioTabId } from "../common/Tabs/TabContent";
/**
 * Audiobook Viewer
 * 
 * Full-featured audiobook player with:
 - Playback controls (play, pause, skip, speed)
 - Chapter navigation
 - Bookmark management
 - Sleep timer
 - Transcript sync and text selection
 - Extract creation from audio + text
 - Progress tracking
 */

import { GLOBAL_AUDIO_PLAYBACK_ENABLED } from "../../services/audio/audioPlaybackRollout";
import { useAudioPlaybackStore } from "../../stores/audioPlaybackStore";
import { useAccountStore } from "../../stores/accountStore";
import { runAudioAction } from "../audio/audioPlayerActions";
import { getActiveSession } from "../../utils/listeningSessionService";
import { useState, useRef, useEffect, useCallback, useMemo, type SyntheticEvent } from "react";
import {
  ArrowCounterClockwise,
  ArrowsInSimple,
  ArrowsOutSimple,
  Bookmark,
  BookmarkSimple,
  CaretLeft,
  CaretRight,
  CircleNotch,
  Clock,
  Headphones,
  Info,
  List,
  Microphone,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Tag,
  TextT,
  X,
} from "@phosphor-icons/react";
import { cn } from "../../utils";
import { Document } from "../../types/document";
import { useI18n } from "../../lib/i18n";
import {
  SponsorBlockCut,
  SponsorBlockSegment,
  getSponsorBlockCuts,
  fetchSponsorBlockSegments,
  extractVideoID,
  getCategoryDisplayName,
} from "../../api/sponsorblock";
import { useSponsorBlock } from "../../hooks/useSponsorBlock";
import type {
  AudiobookMetadata,
  AudiobookChapter,
  AudiobookTranscript,
} from "../../api/audiobooks";
import * as audiobookApi from "../../api/audiobooks";
import { useToast } from "../common/Toast";
import { CreateExtractDialog } from "../extracts/CreateExtractDialog";
import { useTranscriptionStore } from "../../stores/useTranscriptionStore";
import { podcastTranscriptState, startPodcastTranscriptionOnce } from "../../services/transcription/podcastTranscriptResolution";
import { useSettingsStore } from "../../stores/settingsStore";
import {
  enqueueAutoTranscription,
  getTranscriptionStatus,
  type TranscriptionQueueEntry,
} from "../../api/transcription";
import { invokeCommand, isTauri, listen } from "../../lib/tauri";
import { loadDesktopAudioSource } from "./desktopAudioSource";
import { getSectionAudioUrl } from "../../stores/audioEditionGenerationStore";
import { useMobileShell } from "../../hooks/useMobileShell";
import { updateDocument as updateDocumentApi, updateDocumentProgressAuto, updateDocumentContent, getDocument } from "../../api/documents";
import { getDocumentPosition, saveDocumentPosition, timePosition } from "../../api/position";
import { getEpisodePosition, updateEpisodePosition, markEpisodePlayed, downloadEpisodeAudio, getDownloadedEpisodePath, getPodcastTranscript, transcribePodcastEpisode, transcribePodcastEpisodeWithGroq, transcribePodcastEpisodeWithOpenRouter, transcribePodcastEpisodeOnDevice } from "../../api/podcast";
import { isNativeMobile } from "../../lib/tauri";
import { logAudiobookDiagnostic } from "../../lib/audiobookDiagnostics";
import { resolveLocalMediaSource } from "./localMediaSource";
import { getFiniteMediaDuration } from "./localMediaSources";
import { KaraokeText } from "../media/KaraokeText";
import { findActiveWordIndex, type WordTiming } from "../../utils/wordTimings";
import { ResponsiveDialogSheet } from "../adaptive/ResponsiveDialogSheet";
import {
  getEpisodeChapters,
  getEpisodeAdIntervals,
  getPodcastAdSettings,
  detectEpisodeAds,
  filterAdIntervalsBySettings,
} from "../../api/podcastAd";
import type { PodcastChapter, PodcastAdInterval, PodcastAdSettings } from "../../types/podcastAd";
import { PodcastChapterSheet } from "../podcast/PodcastChapterSheet";
import { PodcastTranscriptViewer } from "../podcast/PodcastTranscriptViewer";
import { AdIntervalEditor } from "../podcast/AdIntervalEditor";
import { AdSkipToast } from "../podcast/AdSkipToast";
import { usePaletteActionListener } from "../../commandPalette/paletteActionEvents";
import { useIsActiveTab } from "../common/Tabs";
import {
  describeResolution,
  resolveTranscriptionWithReadiness,
  type SuccessfulResolution,
} from "../../lib/transcriptionProvider";
import { showTranscriptionResolutionFailure } from "../../lib/transcriptionResolutionFailure";
import { useTranscriptionResolution } from "../../hooks/useTranscriptionResolution";
import {
  buildMediaTranscriptSections,
  type SectionNode,
} from "../../utils/sectionIndex";
import { useRemoteMediaBridge } from "../../hooks/useRemoteMediaBridge";
import { useListeningSessionTracker } from "../../hooks/useListeningSessionTracker";
import { StudyModeToggle } from "../audio/StudyModeToggle";
import { ListeningSessionInbox } from "../audio/ListeningSessionInbox";
import { ListenLaterQueue } from "../audio/ListenLaterQueue";
import { useListenLaterStore } from "../../stores/listenLaterStore";
import { getAudioEditionAnchors, getAudioEditionByDocument } from "../../api/audioEditions";
import { sectionAudioBlobCache, useAudioEditionGenerationStore, type GenerationJob } from "../../stores/audioEditionGenerationStore";
import { ensureTranscriptEdition } from "../../utils/transcriptEdition";
import { resolveRecentPassage } from "../../utils/audioEditionAnchors";
import type { RemoteMediaContext } from "../../utils/remoteMediaDispatcher";
import type { AudioEdition, AudioEditionAnchor, AudioSourceKey } from "../../types/audioEdition";
import {
  getAudioEditionPosition,
  saveAudioEditionPosition,
  writeAudioEditionPositionSync,
} from "../../utils/audioEditionPosition";
import { createLongFormSessionId } from "../../utils/longFormPlaybackSession";
import { createLearningItem } from "../../api/learning-items";
import { LanguageVideoHost } from "../language/LanguageVideoHost";

export type AudiobookPlaybackErrorKind = "source" | "codec";

export interface AudiobookPlaybackErrorState {
  kind: AudiobookPlaybackErrorKind;
  message: string;
}

export function classifyAudiobookPlaybackError(code?: number): AudiobookPlaybackErrorKind {
  return code === 3 || code === 4 ? "codec" : "source";
}

export const AUDIO_EXTENSIONS = new Set(["mp3", "m4a", "m4b", "aac", "wav", "flac", "ogg", "opus", "wma", "aiff"]);

export function isDirectAudioDocument(doc: { fileType?: string; filePath?: string }): boolean {
  if (doc.fileType === "audio") return true;
  const ext = doc.filePath?.split(".").pop()?.toLowerCase();
  return Boolean(ext && AUDIO_EXTENSIONS.has(ext));
}

export function AudiobookPlaybackErrorNotice({
  error,
  retryLabel,
  onRetry,
}: {
  error: AudiobookPlaybackErrorState | null;
  retryLabel: string;
  onRetry: () => void;
}) {
  if (!error) return null;

  return (
    <div
      role="alert"
      className="mx-4 mb-3 flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
    >
      <span className="text-muted-foreground">{error.message}</span>
      <button
        type="button"
        className="shrink-0 rounded-md border border-border px-3 py-1.5 font-medium hover:bg-muted"
        onClick={onRetry}
      >
        {retryLabel}
      </button>
    </div>
  );
}

export interface AudiobookViewerProps {
  document: Document;
  fileContent?: string;
  initialSeekTime?: number;
  initialTranscriptSegmentId?: string;
  autoPlayOnOpen?: boolean;
  audioRef?: React.RefObject<HTMLAudioElement | null>;
  onTimeUpdate?: (currentTime: number) => void;
  onDurationChange?: (duration: number) => void;
  /** Direct URL to stream remote audio (for podcast episodes) */
  remoteAudioUrl?: string;
  /** Podcast episode ID for position persistence */
  episodeId?: string;
  /** Override title for podcast episodes */
  episodeTitle?: string;
  /** Parent podcast name for display */
  podcastTitle?: string;
  /** Callback when episode finishes playing */
  onEpisodeEnded?: () => void;
  /** Back/exit handler (mobile top-bar back chevron). */
  onBack?: () => void;
  /** Hide the large repeated title block when a parent podcast shell already labels the episode. */
  hideTitleHeader?: boolean;
  /** Publishes transcript-backed chapters to the surrounding Assistant panel. */
  onAssistantSectionsChange?: (sections: SectionNode[]) => void;
  /** Optional explicit controller-backed override (defaults to GLOBAL_AUDIO_PLAYBACK_ENABLED). */
  controllerBacked?: boolean;
  /** Optional explicit queue context when starting playback from a feed/queue. */
  queueKeys?: readonly AudioSourceKey[];
}

function sameAudioSourceKey(left: AudioSourceKey | undefined | null, right: AudioSourceKey | undefined | null): boolean {
  return Boolean(left && right && left.profileKey === right.profileKey && left.kind === right.kind && left.sourceId === right.sourceId);
}

interface AudiobookBookmark {
  id: string;
  time: number;
  title: string;
  note?: string;
  createdAt: string;
}

// Map elapsed time in a pre-cut audio file back to the original uncut timeline (for transcripts/chapters)
function mapCutTimeToOriginalTime(t: number, cuts: SponsorBlockCut[]): number {
  let mappedTime = t;
  const sortedCuts = [...cuts].sort((a, b) => a.cutStart - b.cutStart);
  for (const cut of sortedCuts) {
    if (t > cut.cutStart) {
      mappedTime += (cut.originalEnd - cut.originalStart);
    }
  }
  return mappedTime;
}

// Map a time in the original uncut timeline to the corresponding time in the pre-cut file (for seeking)
function mapOriginalTimeToCutTime(t: number, cuts: SponsorBlockCut[]): number {
  let reduction = 0;
  const sortedCuts = [...cuts].sort((a, b) => a.originalStart - b.originalStart);
  for (const cut of sortedCuts) {
    if (t >= cut.originalEnd) {
      reduction += (cut.originalEnd - cut.originalStart);
    } else if (t > cut.originalStart) {
      reduction += (t - cut.originalStart);
      break;
    }
  }
  return t - reduction;
}

interface SleepTimer {
  minutes?: number;
  endTime?: number;
  mode: "time" | "chapter";
}

interface MultiPartInfo {
  totalParts: number;
  partFiles: string[];
  partDurations: number[];
}

// Re-exported for callers that historically imported it from here; the
// implementation now lives in utils/wordTimings so the YouTube transcript panel
// can share the exact same active-word math.
export { findActiveWordIndex };

function parseTranscriptWordTimings(raw: unknown): WordTiming[] | undefined {
  if (typeof raw !== "string" || !raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Array<{
      word?: string;
      text?: string;
      start_ms?: number;
      end_ms?: number;
      startMs?: number;
      endMs?: number;
    }>;
    if (!Array.isArray(parsed)) return undefined;
    const timings = parsed
      .map((word) => ({
        word: typeof word.word === "string" ? word.word : word.text ?? "",
        start_ms: Number(word.start_ms ?? word.startMs),
        end_ms: Number(word.end_ms ?? word.endMs),
        source: "measured" as const,
      }))
      .filter((word) => word.word.trim().length > 0 && Number.isFinite(word.start_ms) && Number.isFinite(word.end_ms) && word.end_ms > word.start_ms);
    return timings.length > 0 ? timings : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Render a transcript segment's text. When per-word timings are available (Groq
 * word-level transcription) AND this segment is the active one, highlight the
 * single word currently being spoken (karaoke-style), syncing to `currentTime`.
 * Otherwise render the plain segment text.
 */
function PodcastSegmentText({
  text,
  wordTimings,
  currentTime,
  isActive,
}: {
  text: string;
  wordTimings?: WordTiming[];
  currentTime: number;
  isActive: boolean;
}) {
  return (
    <p className="text-sm leading-relaxed">
      <KaraokeText
        text={text}
        wordTimings={wordTimings}
        currentTime={currentTime}
        isActive={isActive}
      />
    </p>
  );
}

export function AudiobookViewer(props: AudiobookViewerProps) {
  return <AudiobookViewerSurface {...props} />;
}

function AudiobookViewerSurface({
  document,
  fileContent,
  initialSeekTime,
  initialTranscriptSegmentId,
  autoPlayOnOpen = false,
  audioRef: externalAudioRef,
  onTimeUpdate,
  onDurationChange,
  remoteAudioUrl,
  episodeId,
  episodeTitle,
  podcastTitle,
  onEpisodeEnded,
  onBack,
  hideTitleHeader = false,
  onAssistantSectionsChange,
  controllerBacked: controllerBackedProp,
  queueKeys,
}: AudiobookViewerProps) {
  const controllerBacked = controllerBackedProp ?? GLOBAL_AUDIO_PLAYBACK_ENABLED;
  const profileKey = useAccountStore((state) => (state.user?.id ? `account:${state.user.id}` : "local"));
  const internalAudioRef = useRef<HTMLAudioElement>(null);
  const reportSessionPlayback = useSessionPlayback(true);
  useActiveLearningSpan(
    {
      modality: episodeId ? "podcast" : "audiobook",
      surface: episodeId ? "podcast_player" : "audiobook_player",
      entityKind: "document",
      entityId: document.id,
      documentId: document.id,
      allowBackground: true,
    },
    Boolean(document?.id),
  );
  const audioRef = externalAudioRef ?? internalAudioRef;
  const transcriptRef = useRef<HTMLDivElement>(null);
  const { success: showSuccess, info: showInfo, error: showError } = useToast();
  const { t } = useI18n();

  // SponsorBlock integration states
  const [sponsorBlockCuts, setSponsorBlockCuts] = useState<SponsorBlockCut[]>([]);
  const [sponsorBlockSegments, setSponsorBlockSegments] = useState<SponsorBlockSegment[]>([]);
  const [skipNotification, setSkipNotification] = useState<{
    category: string;
    savedSeconds?: number;
    originalStart?: number;
    originalEnd?: number;
    undoable: boolean;
  } | null>(null);

  const notifiedCutsRef = useRef<Set<string>>(new Set());
  const skippedSegmentsRef = useRef<Set<string>>(new Set());
  const temporarilyDisabledSegmentsRef = useRef<Set<string>>(new Set());
  const skipNotificationTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleUndoSkip = (originalStart: number, _originalEnd: number, category: string) => {
    const segment = sponsorBlockSegments.find(s => s.segment[0] === originalStart);
    if (segment) {
      temporarilyDisabledSegmentsRef.current.add(segment.UUID);
    }

    if (controllerBacked) {
      setCurrentTime(originalStart);
      currentTimeRef.current = originalStart;
      void runAudioAction(async (owner) => {
        await owner.seekTo(originalStart);
        await owner.play();
      });
    } else if (audioRef.current) {
      audioRef.current.currentTime = originalStart;
      setCurrentTime(originalStart);
      currentTimeRef.current = originalStart;
      audioRef.current.play().catch(() => {});
    }
    
    setSkipNotification(null);
    showSuccess("Playing skipped segment: " + getCategoryDisplayName(category as any));
  };
  const {
    profiles,
    fetchProfiles,
    currentStatus,
    activeJob,
    activeSegments,
    activeTranscriptBookId,
    activeTranscriptStatus,
    activeTranscriptChapterId,
    loadTranscript,
    transcriptionProgress,
  } = useTranscriptionStore();
  const documentTranscriptSegments = useMemo(
    () => activeTranscriptBookId === document.id ? activeSegments : [],
    [activeSegments, activeTranscriptBookId, document.id],
  );
  
  // Core playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [buffered, setBuffered] = useState(0);
  
  // Multi-part handling
  const [multiPartInfo, setMultiPartInfo] = useState<MultiPartInfo | null>(null);
  const [currentPartIndex, setCurrentPartIndex] = useState(0);
  // Synchronous mirror for async continuations (part jumps that resolve their
  // source after await points must check they are still the active part).
  const currentPartIndexRef = useRef(0);
  useEffect(() => {
    currentPartIndexRef.current = currentPartIndex;
  }, [currentPartIndex]);
  const [partSources, setPartSources] = useState<string[]>([]);
  
  // Audiobook data
  const [metadata, setMetadata] = useState<Partial<AudiobookMetadata>>({});
  const [chapters, setChapters] = useState<AudiobookChapter[]>([]);
  const [transcript, setTranscript] = useState<AudiobookTranscript | null>(null);
  const [bookmarks, setBookmarks] = useState<AudiobookBookmark[]>([]);
  
  // UI state
  const [showChapters, setShowChapters] = useState(false);
  // Adaptive (bottom-sheet on mobile / dialog on desktop) chapters picker.
  // Backs the chapter chip above the progress bar and the chapters button in
  // the control cluster, so chapter navigation works everywhere AudiobookViewer
  // is mounted (Audiobooks tab, Queue, PodcastManager, EPUB sync) — including
  // mobile, where the desktop-only left sidebar is unreachable.
  const [showChaptersSheet, setShowChaptersSheet] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [showSleepTimer, setShowSleepTimer] = useState(false);
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null);
  const [selectedText, setSelectedText] = useState("");
  const [isExtractDialogOpen, setIsExtractDialogOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sleepTimer, setSleepTimer] = useState<SleepTimer | null>(null);
  const [fallbackSrc, setFallbackSrc] = useState<string | null>(null);
  const [hasTriedFallback, setHasTriedFallback] = useState(false);
  // Bumped by retryPlayback to re-run source preparation after a failure, so
  // the retry control actually re-resolves the media source instead of leaving
  // an idle player with no src.
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [localCoverUrl, setLocalCoverUrl] = useState<string | undefined>(document.coverImageUrl);
  const [preparedPlaybackPath, setPreparedPlaybackPath] = useState<string | null>(null);
  const [preparedPlaybackSrc, setPreparedPlaybackSrc] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<AudiobookPlaybackErrorState | null>(null);
  const [podcastLocalSrc, setPodcastLocalSrc] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadStatus, setDownloadStatus] = useState<string>("");
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // Podcast transcript state (podcasts are stored separately from document/audiobook transcripts)
  const isPodcast = !!episodeId;
  const [podcastChapters, setPodcastChapters] = useState<PodcastChapter[]>([]);
  const [adIntervals, setAdIntervals] = useState<PodcastAdInterval[]>([]);
  const [podcastAdSettings, setPodcastAdSettings] = useState<PodcastAdSettings | null>(null);
  const activePodcastPolicyIntervals = useMemo(
    () => filterAdIntervalsBySettings(adIntervals, podcastAdSettings),
    [adIntervals, podcastAdSettings]
  );
  const [showAdEditor, setShowAdEditor] = useState(false);
  const [adSkipToastInfo, setAdSkipToastInfo] = useState<{
    intervalId: string;
    category?: string;
    brand?: string;
    fromSec: number;
    toSec: number;
  } | null>(null);

  // Load podcast chapters, ad intervals, and settings; trigger detection if missing
  useEffect(() => {
    if (isPodcast && episodeId) {
      let isMounted = true;
      const loadChaptersAndAds = async (triggerDetectionIfEmpty: boolean) => {
        const [chaps, intervals, adSettings] = await Promise.all([
          getEpisodeChapters(episodeId).catch((err) => {
            console.warn("[AudiobookViewer] Failed to load episode chapters:", err);
            return [] as PodcastChapter[];
          }),
          getEpisodeAdIntervals(episodeId).catch((err) => {
            console.warn("[AudiobookViewer] Failed to load ad intervals:", err);
            return [] as PodcastAdInterval[];
          }),
          getPodcastAdSettings().catch(() => null),
        ]);
        if (!isMounted) return;
        if (adSettings) setPodcastAdSettings(adSettings);
        if (Array.isArray(chaps)) {
          setPodcastChapters(chaps);
          if (chaps.length > 0) {
            setChapters(
              chaps.map((c) => ({
                id: c.chapterIndex + 1,
                title: c.title,
                startTime: c.startMs / 1000,
                endTime: c.endMs / 1000,
                duration: Math.max(0, (c.endMs - c.startMs) / 1000),
              }))
            );
          }
        }
        if (Array.isArray(intervals)) {
          setAdIntervals(intervals);
          if (
            triggerDetectionIfEmpty &&
            intervals.length === 0 &&
            (adSettings?.autoDetectAds ?? true)
          ) {
            void detectEpisodeAds(episodeId).catch(() => undefined);
          }
        }
      };

      void loadChaptersAndAds(true);

      let unlistenAdComplete: (() => void) | undefined;
      let unlistenTxComplete: (() => void) | undefined;
      if (isTauri()) {
        void listen<{ episodeId?: string }>("podcast://ad-detection-complete", (event) => {
          if (event.payload?.episodeId === episodeId && isMounted) {
            void loadChaptersAndAds(false);
          }
        }).then((fn) => {
          if (isMounted) unlistenAdComplete = fn;
          else fn();
        });
        void listen<{ episodeId?: string }>("podcast://transcription-complete", (event) => {
          if (event.payload?.episodeId === episodeId && isMounted) {
            void loadChaptersAndAds(false);
          }
        }).then((fn) => {
          if (isMounted) unlistenTxComplete = fn;
          else fn();
        });
      }

      return () => {
        isMounted = false;
        unlistenAdComplete?.();
        unlistenTxComplete?.();
      };
    }
  }, [isPodcast, episodeId]);
  const configuredTranscriptionResolution = useTranscriptionResolution();
  const isMobile = useMobileShell();
  const [showMobileDetails, setShowMobileDetails] = useState(false);
  const [podcastTranscriptText, setPodcastTranscriptText] = useState<string | null>(null);
  const [podcastTranscriptSegments, setPodcastTranscriptSegments] = useState<Array<{ start: number; end: number; text: string; wordTimings?: Array<{ word: string; start_ms: number; end_ms: number }> }>>([]);
  const [podcastTranscriptionProgress, setPodcastTranscriptionProgress] = useState<{ status: string; progress: number } | null>(null);
  const [podcastTranscriptStatus, setPodcastTranscriptStatus] = useState<string | null>(null);
  const [podcastLookupState, setPodcastLookupState] = useState<"loading" | "ready" | "missing" | "active" | "error">("loading");
  const podcastLookupStateRef = useRef(podcastLookupState);
  podcastLookupStateRef.current = podcastLookupState;
  const [podcastLookupError, setPodcastLookupError] = useState<string | null>(null);
  const [podcastRefresh, setPodcastRefresh] = useState(0);
  const podcastIdentity = useRef(episodeId);
  podcastIdentity.current = episodeId;
  const podcastMounted = useRef(true);
  const podcastRequest = useRef(0);
  const podcastAutoAttempt = useRef<string | null>(null);

  useEffect(() => {
    podcastMounted.current = true;
    return () => {
      podcastMounted.current = false;
      podcastRequest.current += 1;
    };
  }, []);

  const refreshPodcastTranscript = useCallback(async () => {
    if (!episodeId || !podcastMounted.current) return;
    const request = ++podcastRequest.current;
    try {
      const result = await getPodcastTranscript(episodeId);
      if (!podcastMounted.current || podcastIdentity.current !== episodeId || request !== podcastRequest.current) return;
      const state = podcastTranscriptState(result);
      setPodcastTranscriptText(result.text || null);
      setPodcastTranscriptSegments(result.segments || []);
      setPodcastTranscriptStatus(result.status);
      setPodcastLookupState(state);
      setPodcastLookupError(state === "error" ? "The saved transcript could not be loaded. Retry loading before starting another transcription." : null);
      setPodcastTranscriptionProgress(state === "active" ? { status: result.status, progress: result.progress ?? 0 } : null);
    } catch (error) {
      if (!podcastMounted.current || podcastIdentity.current !== episodeId || request !== podcastRequest.current) return;
      setPodcastLookupState("error");
      setPodcastLookupError(error instanceof Error ? error.message : String(error));
      setPodcastTranscriptionProgress(null);
    }
  }, [episodeId]);

  const assistantTranscriptSections = useMemo(() => {
    const hasRealChapters = chapters.length > 1
      || (chapters.length === 1
        && chapters[0]?.title
        && chapters[0].title.trim().toLowerCase() !== "chapter 1");
    if (!hasRealChapters) return [];
    const timedSegments = isPodcast
      ? podcastTranscriptSegments
      : (transcript?.segments || documentTranscriptSegments);
    return buildMediaTranscriptSections(document.id, chapters, timedSegments);
  }, [chapters, document.id, documentTranscriptSegments, isPodcast, podcastTranscriptSegments, transcript?.segments]);

  useEffect(() => {
    onAssistantSectionsChange?.(assistantTranscriptSections);
  }, [assistantTranscriptSections, onAssistantSectionsChange]);

  // Bookmark annotations state
  const [showBookmarkNoteModal, setShowBookmarkNoteModal] = useState(false);
  const [newBookmarkTime, setNewBookmarkTime] = useState<number | null>(null);
  const [bookmarkTitleInput, setBookmarkTitleInput] = useState("");
  const [bookmarkNoteInput, setBookmarkNoteInput] = useState("");

  // Smart audio enhancements (Web Audio API)
  const [audioContext, setAudioContext] = useState<AudioContext | null>(null);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);
  const [gainNode, setGainNode] = useState<GainNode | null>(null);
  const [silenceSkipEnabled, setSilenceSkipEnabled] = useState(false);
  const [volumeBoostEnabled, setVolumeBoostEnabled] = useState(false);

  // Listening statistics & tracking
  const lastTimeRef = useRef(0);
  const pendingListeningSecondsRef = useRef(0);

  // Audiobook (non-podcast) Groq transcription state. Used on mobile and when
  // the provider is Groq — the auto-transcription queue worker has no Groq path,
  // so we drive the dedicated transcribe_audio_file_groq command from here.
  const [audiobookTranscriptionProgress, setAudiobookTranscriptionProgress] = useState<{ status: string; progress: number; message?: string } | null>(null);
  const [activeTranscriptionResolution, setActiveTranscriptionResolution] = useState<SuccessfulResolution | null>(null);
  const [localQueueEntry, setLocalQueueEntry] = useState<TranscriptionQueueEntry | null>(null);

  const shouldPlayAfterDownloadRef = useRef(false);
  const pendingAutoplayAfterDownloadRef = useRef(false);

  const documentIdRef = useRef(document.id);
  const currentTimeRef = useRef(0);
  const currentGlobalTimeRef = useRef(0);
  const durationRef = useRef(0);
  const totalDurationSecondsRef = useRef<number | undefined>(undefined);
  const lastSavedGlobalTimeRef = useRef(0);
  const pendingSeekTimeRef = useRef<number | null>(null);
  const pendingAutoplayAfterFallbackRef = useRef(false);
  const fallbackAttemptedRef = useRef(false);
  const appliedInitialSeekRef = useRef<string | null>(null);
  // Tracks whether the mount-time position/volume/rate restore has already run
  // for the current playback session. Without this, the restore effect re-fires
  // every time `document.currentPage` updates (the 5s auto-save mutates it),
  // which re-seeks the audio element backward and creates a "play 6s, jump back
  // 2s, repeat" feedback loop. Keyed by the session identity, not by progress.
  const restoredSessionRef = useRef<string | null>(null);
  // Always-latest reference to loadSavedPosition so the once-per-session restore
  // effect can invoke it without depending on the callback's identity (which
  // also changes on every `document.currentPage` update).
  const loadSavedPositionRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    fallbackAttemptedRef.current = false;
    setHasTriedFallback(false);
    setPlaybackError(null);
    setFallbackSrc(null);
  }, [document.id]);

  // Auto-fetch cover if document has none
  useEffect(() => {
    if (document.coverImageUrl) {
      setLocalCoverUrl(document.coverImageUrl);
      return;
    }

    // Skip local file cover extraction for remote podcast episodes
    const isRemote = document.filePath?.startsWith("http://") || document.filePath?.startsWith("https://") || document.filePath?.startsWith("data:");
    if (isRemote || (!document.filePath && remoteAudioUrl) || episodeId) {
      return;
    }

    let cancelled = false;

    const fetchCover = async () => {
      try {
        if (document.filePath) {
          const embeddedCover = await audiobookApi.extractAudioCoverArt(document.filePath);
          if (cancelled) return;

          if (embeddedCover) {
            setLocalCoverUrl(embeddedCover);
            try {
              await updateDocumentApi(document.id, {
                ...document,
                coverImageUrl: embeddedCover,
              } as any);
            } catch (_e) { /* non-critical */ }
            return;
          }
        }

        const author = metadata.author || document.metadata?.author;
        const covers = await audiobookApi.searchAudiobookCover(document.title, author);
        if (cancelled) return;

        if (covers.length > 0) {
          setLocalCoverUrl(covers[0]);
          try {
            await updateDocumentApi(document.id, {
              ...document,
              coverImageUrl: covers[0],
            } as any);
          } catch (_e) { /* non-critical */ }
        }
      } catch (error) {
        console.error("[AudiobookViewer] Failed to auto-fetch cover:", error);
      }
    };

    fetchCover();

    return () => { cancelled = true; };
  }, [document.id, document.coverImageUrl, document.filePath, remoteAudioUrl]);

  const sponsorBlock = useSponsorBlock();

  useEffect(() => {
    let cancelled = false;
    const loadSponsorBlockData = async () => {
      const id = episodeId || document.id;
      if (id) {
        try {
          const cuts = await getSponsorBlockCuts(id);
          if (cancelled) return;
          if (cuts && cuts.length > 0) {
            setSponsorBlockCuts(cuts);
            return; // Downloaded pre-cut audio, skip live segment fetches
          }
        } catch (error) {
          console.warn("[SponsorBlock] Failed to check for pre-cut metadata:", error);
        }
      }

      const targetUrl = remoteAudioUrl || document.filePath;
      if (targetUrl) {
        const videoIdResult = extractVideoID(targetUrl);
        if (videoIdResult && videoIdResult.platform === "youtube") {
          if (!sponsorBlock.canFetch) {
            if (!cancelled) setSponsorBlockSegments([]);
            return;
          }
          try {
            const fetched = await fetchSponsorBlockSegments(
              videoIdResult.videoID,
              sponsorBlock.enabledCategories,
              sponsorBlock.cacheDurationHours
            );
            if (!cancelled) {
              setSponsorBlockSegments(sponsorBlock.filterSegments(fetched));
            }
          } catch (error) {
            console.warn("[SponsorBlock] Failed to fetch live segments:", error);
          }
        }
      }
    };

    loadSponsorBlockData();
    return () => { cancelled = true; };
  }, [document.id, document.filePath, remoteAudioUrl, episodeId]);

  useEffect(() => {
  }, [fileContent]);
  useEffect(() => {
  }, [remoteAudioUrl]);

  useEffect(() => {
    documentIdRef.current = document.id;
    const loadAudiobookData = async () => {
      const data = localStorage.getItem(`audiobook-${document.id}`);
      if (data) {
        try {
          const parsed = JSON.parse(data);
          setMetadata(parsed.metadata || {});
          setChapters(parsed.chapters || []);
          setTranscript(parsed.transcript || null);

          if (parsed.multiPart) {
            setMultiPartInfo(parsed.multiPart);
            setPartSources(parsed.multiPart.partFiles);
          }

          // Ensure transcript text is available to the AI assistant via documents.content
          if (parsed.transcript?.fullText && isTauri()) {
            try {
              const doc = await getDocument(document.id);
              if (!doc?.content) {
                await updateDocumentContent(document.id, parsed.transcript.fullText);
              }
            } catch { /* non-critical */ }
          }
        } catch {
        /* Audio playback error handling */ }
      }
      
      const bookmarksData = localStorage.getItem(`audiobook-${document.id}-bookmarks`);
      if (bookmarksData) {
        try {
          setBookmarks(JSON.parse(bookmarksData));
        } catch {
        /* Audio format detection */ }
      }
    };
    
    loadAudiobookData();
  }, [document.id]);

  // In-place document switches (same mounted viewer, new document.id) must
  // fully reset the previous book's playlist state BEFORE the single-file
  // resolution below runs: otherwise the stale `editionOwnsPlaylistRef` from
  // the previous multi-file book makes the single-file effect bail, and the
  // previous book's partSources keep feeding the <audio> element. Declared
  // above that effect so it runs first within the same commit.
  useEffect(() => {
    editionOwnsPlaylistRef.current = false;
    resolvedSectionUrlsRef.current = {};
    setResolvedSectionUrls({});
    setMultiPartInfo(null);
    setPartSources([]);
    setCurrentPartIndex(0);
    setPreparedPlaybackPath(null);
    setPreparedPlaybackSrc(null);
    setPodcastLocalSrc(null);
    setFallbackSrc(null);
    fallbackAttemptedRef.current = false;
    setHasTriedFallback(false);
  }, [document.id]);

  useEffect(() => {
    const isDirectAudio = isDirectAudioDocument(document);
    const ext = document.filePath?.split(".").pop()?.toLowerCase();
    if (controllerBacked || !isTauri() || !document.filePath || editionOwnsPlaylistRef.current || !isDirectAudio || episodeId) {
      setPreparedPlaybackPath(null);
      setPreparedPlaybackSrc(null);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        if (isNativeMobile()) {
          // Resolve the canonical app-managed path to the loopback media
          // server. This keeps Tauri source ownership in this component even
          // when a parent happens to have a stale source URL.
          const resolved = await resolveLocalMediaSource(document.filePath, "audio");
          if (!cancelled) {
            setPreparedPlaybackPath(document.filePath);
            setPreparedPlaybackSrc(resolved.src);
            logAudiobookDiagnostic("source_resolution", {
              documentId: document.id,
              filePath: document.filePath,
              strategy: resolved.strategy,
              status: "success",
            });
          }
          return;
        }

        // All Tauri platforms (desktop and mobile) resolve through the local
        // streaming media server (get_media_stream_url) — Range-capable HTTP,
        // no asset protocol. On Android the asset protocol buffers the entire
        // file into a Java WebResourceResponse body, which OOMs for large
        // audiobooks/podcasts (see src-tauri/src/media_server.rs); on desktop
        // the asset protocol is disabled entirely (no app.security.assetProtocol
        // block), so convertFileSrc URLs are never served.
        const resolvePlaybackUrl = async (path: string): Promise<string> =>
          invokeCommand<string>("get_media_stream_url", { filePath: path });

        // m4b transcoding via prepareAudiobookPlayback (ffmpeg) is desktop-only:
        // Android has no ffmpeg sidecar, so the transcode throws and leaves the
        // player without a source. Android's <audio> element decodes m4b
        // (AAC-LC in MP4) natively, and the local media server already serves
        // the file with HTTP Range support, so on mobile we stream the original
        // m4b directly — same path mp3/etc. already take below.
        if (ext === "m4b" && !isNativeMobile()) {
          const preparedPath = await audiobookApi.prepareAudiobookPlayback(document.filePath);
          const preparedUrl = await resolvePlaybackUrl(preparedPath);
          if (!cancelled) {
            setPreparedPlaybackPath(preparedPath);
            setPreparedPlaybackSrc(preparedUrl);
            logAudiobookDiagnostic("source_resolution", {
              documentId: document.id,
              filePath: preparedPath,
              strategy: "local-media-server",
              status: "success",
            });
          }
        } else {
          // Other audio formats (mp3, m4b on mobile, etc.) can play directly
          const url = await resolvePlaybackUrl(document.filePath);
          if (!cancelled) {
            setPreparedPlaybackPath(document.filePath);
            setPreparedPlaybackSrc(url);
            logAudiobookDiagnostic("source_resolution", {
              documentId: document.id,
              filePath: document.filePath,
              strategy: "local-media-server",
              status: "success",
            });
          }
        }
      } catch (error) {
        console.error("[AudiobookViewer] Failed to prepare playback:", error);
        logAudiobookDiagnostic("source_resolution", {
          documentId: document.id,
          filePath: document.filePath,
          status: "failed",
          message: error instanceof Error ? error.message : String(error),
        }, "error");
        if (!cancelled) {
          setPreparedPlaybackPath(null);
          setPreparedPlaybackSrc(null);
          // Surface the failure instead of leaving the player idle with a
          // cleared source: the error notice + retry render from here.
          setPlaybackError({
            kind: "source",
            message: `${t("viewer.unableToLoadAudio")}: ${error instanceof Error ? error.message : String(error)}`,
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [document.id, document.filePath, retryAttempt]);

  useEffect(() => {
    if (controllerBacked || !isTauri() || !episodeId) {
      setPodcastLocalSrc(null);
      setIsDownloading(false);
      return;
    }

    let cancelled = false;
    let unlistenProgress: (() => void) | null = null;

    void (async () => {
      try {
        const localPath = await getDownloadedEpisodePath(episodeId);
        if (localPath) {
          if (!cancelled) {
            // Stream via the local media server (Range requests) on every
            // platform — the Tauri asset protocol (convertFileSrc) buffers the
            // whole file into the Java heap on Android and OOMs on large
            // podcasts, and is disabled (unserved) on desktop.
            const localUrl = await invokeCommand<string>("get_media_stream_url", { filePath: localPath });
            setPodcastLocalSrc(localUrl);
            setIsDownloading(false);
          }
          return;
        }

        if (remoteAudioUrl) {
          if (cancelled) return;
          setIsDownloading(true);
          setDownloadProgress(0);
          setDownloadStatus("downloading");
          setDownloadError(null);

          const unlisten = await listen<{ episodeId: string; progress: number; status?: string }>(
            "podcast://download-progress",
            (e) => {
              if (e.payload.episodeId === episodeId && !cancelled) {
                setDownloadProgress(e.payload.progress);
                if (e.payload.status) {
                  setDownloadStatus(e.payload.status);
                }
              }
            }
          );
          unlistenProgress = unlisten;

          const downloadedPath = await downloadEpisodeAudio(episodeId, remoteAudioUrl, undefined);

          if (!cancelled) {
            const localUrl = await invokeCommand<string>("get_media_stream_url", { filePath: downloadedPath });
            const currentAudio = audioRef.current;
            const wasPlaying = Boolean(currentAudio && !currentAudio.paused);
            const isActivelyPlaying = Boolean(
              isPlaying ||
              wasPlaying ||
              (currentAudio && Number.isFinite(currentAudio.currentTime) && currentAudio.currentTime > 0) ||
              currentTimeRef.current > 0
            );

            setIsDownloading(false);

            if (isActivelyPlaying) {
              // The episode was already streaming smoothly via remoteAudioUrl.
              // Swapping the <audio src> mid-playback aborts active audio buffers,
              // triggers CoreAudio ring buffer leaks on macOS, and will fail if
              // loopback streaming has mixed-content/codec restrictions in WKWebView.
              // The downloaded file remains on disk for future plays and offline cache.
              console.log("[AudiobookViewer] Background download complete; preserving active remote stream without mid-playback swap");
            } else {
              setPodcastLocalSrc(localUrl);
              if (shouldPlayAfterDownloadRef.current || autoPlayOnOpen) {
                pendingAutoplayAfterDownloadRef.current = true;
              }
            }
          }
        } else if (!cancelled) {
          setPodcastLocalSrc(null);
        }
      } catch (error) {
        console.warn("[AudiobookViewer] Auto-download failed:", error);
        if (!cancelled) {
          setIsDownloading(false);
          setDownloadError(error instanceof Error ? error.message : "Download failed");
        }
      }
    })();

    return () => {
      cancelled = true;
      if (unlistenProgress) {
        unlistenProgress();
      }
    };
  }, [episodeId, remoteAudioUrl, autoPlayOnOpen]);

  useEffect(() => {
    if (!isTauri() || !document.filePath || multiPartInfo || episodeId) {
      return;
    }

    const hasRealChapters = chapters.length > 1
      || (chapters.length === 1 && chapters[0]?.title && chapters[0].title !== "Chapter 1");
    const hasMetadataTitle = Boolean(metadata.title);
    const hasMetadataDuration = getFiniteMediaDuration(Number(metadata.duration)) !== null;
    if (hasRealChapters && hasMetadataTitle && hasMetadataDuration) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const parsed = await audiobookApi.parseAudiobookMetadata(document.filePath);
        if (cancelled) return;

        setMetadata((prev) => ({
          ...parsed,
          ...prev,
          title: prev.title || parsed.title,
          author: prev.author || parsed.author,
          duration: prev.duration || parsed.duration,
        }));

        if (!hasRealChapters && parsed.chapters?.length) {
          setChapters(parsed.chapters);
        }

        const existingRaw = localStorage.getItem(`audiobook-${document.id}`);
        if (existingRaw) {
          try {
            const existing = JSON.parse(existingRaw);
            localStorage.setItem(`audiobook-${document.id}`, JSON.stringify({
              ...existing,
              metadata: {
                ...parsed,
                ...existing.metadata,
                title: existing.metadata?.title || parsed.title,
                author: existing.metadata?.author || parsed.author,
                duration: existing.metadata?.duration || parsed.duration,
              },
              chapters: hasRealChapters ? existing.chapters : parsed.chapters,
            }));
          } catch {
            // Ignore localStorage repair failures.
          }
        }
      } catch (error) {
        console.warn("[AudiobookViewer] Failed to refresh audiobook metadata:", error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [chapters, document.filePath, document.id, metadata.title, multiPartInfo]);

  const getTotalDurationSeconds = useCallback((): number | undefined => {
    if (multiPartInfo?.partDurations?.length) {
      const sum = multiPartInfo.partDurations.reduce(
        (acc, d) => acc + (Number.isFinite(d) ? d : 0),
        0
      );
      return Number.isFinite(sum) && sum > 0 ? Math.floor(sum) : undefined;
    }
    return Number.isFinite(durationRef.current) && durationRef.current > 0
      ? Math.floor(durationRef.current)
      : undefined;
  }, [multiPartInfo?.partDurations]);

  // Keep a ref for cleanup/unmount saves (avoid stale closures).
  useEffect(() => {
    totalDurationSecondsRef.current = getTotalDurationSeconds();
  }, [getTotalDurationSeconds, duration, multiPartInfo?.partDurations]);

  const toGlobalSeconds = useCallback(
    (partIndex: number, timeInPart: number): number => {
      if (!multiPartInfo?.partDurations?.length) return timeInPart;
      const base = multiPartInfo.partDurations
        .slice(0, Math.max(0, partIndex))
        .reduce((acc, d) => acc + (Number.isFinite(d) ? d : 0), 0);
      return base + timeInPart;
    },
    [multiPartInfo?.partDurations]
  );

  const fromGlobalSeconds = useCallback(
    (globalSeconds: number): { partIndex: number; timeInPart: number } => {
      if (!multiPartInfo?.partDurations?.length) {
        return { partIndex: 0, timeInPart: globalSeconds };
      }

      const totalParts = multiPartInfo.partDurations.length;
      let remaining = Math.max(0, globalSeconds);
      for (let i = 0; i < totalParts; i++) {
        const d = Number.isFinite(multiPartInfo.partDurations[i]) ? multiPartInfo.partDurations[i] : 0;
        if (remaining < d || i === totalParts - 1) {
          return { partIndex: i, timeInPart: Math.min(remaining, Math.max(0, d - 0.25)) };
        }
        remaining -= d;
      }

      return { partIndex: 0, timeInPart: globalSeconds };
    },
    [multiPartInfo?.partDurations]
  );

  // -----------------------------------------------------------------------
  // Audio Edition integration (openspec add-audio-editions-and-hands-free-
  // study-mode): ready editions become a section playlist on the existing
  // multi-part machinery; transcripts become anchor sources; every remote
  // media command flows through the single dispatcher.
  // -----------------------------------------------------------------------

  const [audioEdition, setAudioEdition] = useState<AudioEdition | null>(null);
  const [editionLookupDone, setEditionLookupDone] = useState(false);
  const audioEditionRef = useRef<AudioEdition | null>(null);
  useEffect(() => {
    audioEditionRef.current = audioEdition;
  }, [audioEdition]);
  const [sectionAnchors, setSectionAnchors] = useState<AudioEditionAnchor[]>([]);
  const [showInbox, setShowInbox] = useState(false);
  const [showListenLater, setShowListenLater] = useState(false);
  const [ownerTimeInPart, setOwnerTimeInPart] = useState(0);
  const preMuteVolumeRef = useRef(1);
  const [controllerAttemptedSourceSig, setControllerAttemptedSourceSig] = useState<string | null>(null);

  const viewerSourceKey = useMemo<AudioSourceKey | null>(() => {
    if (episodeId) return { profileKey, kind: "podcast", sourceId: episodeId };
    if (isDirectAudioDocument(document)) return { profileKey, kind: "audiobook", sourceId: document.id };
    if (audioEdition && audioEdition.provider !== "transcript") {
      return { profileKey, kind: "audio_edition", sourceId: audioEdition.id };
    }
    return null;
  }, [audioEdition, document, episodeId, profileKey]);
  const viewerSourceSignature = viewerSourceKey ? JSON.stringify(viewerSourceKey) : "";
  const isOwnerSource = useAudioPlaybackStore((state) =>
    Boolean(controllerBacked && viewerSourceKey && sameAudioSourceKey(state.snapshot?.sourceKey, viewerSourceKey)),
  );
  const activeOtherTitle = useAudioPlaybackStore((state) =>
    controllerBacked && state.snapshot && (!viewerSourceKey || !sameAudioSourceKey(state.snapshot.sourceKey, viewerSourceKey))
      ? state.snapshot.metadata.title
      : null,
  );
  const ownerControlError = useAudioPlaybackStore((state) => (controllerBacked ? state.controlError : null));
  const ownerCapabilities = useAudioPlaybackStore((state) => (controllerBacked ? state.snapshot?.capabilities : undefined));
  const ownerPolicySkip = useAudioPlaybackStore((state) => (controllerBacked ? state.snapshot?.policySkip : undefined));

  // Owner-lifetime source policy: the session skips sponsor intervals even when
  // this presentation unmounts. The viewer only supplies policy and notification.
  useEffect(() => {
    if (!controllerBacked || !isOwnerSource) return;
    const sponsorIntervals = sponsorBlockSegments.map(segment => ({
      id: segment.UUID,
      category: segment.category,
      startSec: segment.segment[0],
      endSec: segment.segment[1],
    }));
    const combined = [...sponsorIntervals, ...activePodcastPolicyIntervals];
    void runAudioAction(owner => { owner.setPolicyIntervals?.(combined); });
  }, [controllerBacked, isOwnerSource, sponsorBlockSegments, activePodcastPolicyIntervals]);

  useEffect(() => {
    if (!controllerBacked || !ownerPolicySkip) return;
    if (podcastAdSettings?.showSkipNotifications === false) return;
    setAdSkipToastInfo({
      intervalId: ownerPolicySkip.id,
      category: ownerPolicySkip.category,
      fromSec: ownerPolicySkip.fromSec,
      toSec: ownerPolicySkip.toSec,
    });
  }, [controllerBacked, ownerPolicySkip, podcastAdSettings?.showSkipNotifications]);

  const handleUndoAdSkip = (intervalId: string, fromSec: number) => {
    if (controllerBacked) {
      void runAudioAction(owner => {
        owner.bypassPolicyInterval?.(intervalId);
        owner.seekTo?.(fromSec);
      });
    } else if (audioRef.current) {
      temporarilyDisabledSegmentsRef.current.add(intervalId);
      audioRef.current.currentTime = fromSec;
      setCurrentTime(fromSec);
      currentTimeRef.current = fromSec;
    }
    setAdSkipToastInfo(null);
  };

  const skipPodcastAdAtTime = useCallback(
    (audio: HTMLAudioElement, time: number, lookaheadSec: number): boolean => {
      if (activePodcastPolicyIntervals.length === 0) return false;
      for (const interval of activePodcastPolicyIntervals) {
        if (
          time + lookaheadSec >= interval.startSec &&
          time < interval.endSec &&
          !skippedSegmentsRef.current.has(interval.id) &&
          !temporarilyDisabledSegmentsRef.current.has(interval.id)
        ) {
          skippedSegmentsRef.current.add(interval.id);
          const target = Math.max(0, interval.endSec + 0.05);
          audio.currentTime = target;
          setCurrentTime(target);
          currentTimeRef.current = target;
          if (podcastAdSettings?.showSkipNotifications !== false) {
            setAdSkipToastInfo({
              intervalId: interval.id,
              category: interval.category,
              fromSec: interval.startSec,
              toSec: interval.endSec,
            });
          }
          return true;
        }
      }
      return false;
    },
    [activePodcastPolicyIntervals, podcastAdSettings?.showSkipNotifications]
  );

  // In legacy (!controllerBacked) mode, immediately skip if playhead is already inside an ad
  // when intervals arrive or update (e.g. pre-roll at 0:00).
  useEffect(() => {
    if (controllerBacked || !audioRef.current || audioRef.current.readyState < 1) return;
    skipPodcastAdAtTime(audioRef.current, audioRef.current.currentTime, 0.120);
  }, [controllerBacked, skipPodcastAdAtTime]);
  /** Sections kept live ahead of the playhead (working set, task 5.6). */
const WORKING_SET_AHEAD = 2;

/** URLs usable as <audio src> directly (blob cache, http(s) stream, data URL).
 * Staged filesystem paths from imported multi-file sections are NOT — they
 * resolve through the media server / local-media resolver first. */
function isDirectPlaybackUrl(path?: string | null): boolean {
  if (!path) return false;
  return /^(blob:|https?:|data:)/i.test(path);
}

  // Resolve a staged filesystem path into a playable URL (media server on
  // desktop, local-media resolver on native mobile). Shared by the working-set
  // effect and imperative jumps like goToPart.
  const resolveSectionPlaybackUrl = useCallback(
    async (filePath: string): Promise<string> => {
      if (isDirectPlaybackUrl(filePath)) return filePath;
      if (isNativeMobile()) {
        return (await resolveLocalMediaSource(filePath, "audio")).src;
      }
      return invokeCommand<string>("get_media_stream_url", { filePath });
    },
    [],
  );

const editionSectionIdsRef = useRef<string[]>([]);
  /** Section RECORDS for the edition playlist (working-set resolution, 5.6). */
  const editionReadySectionsRef = useRef<
    { id: string; audioFilePath?: string | null; title?: string }[]
  >([]);
  // True once a non-transcript ready edition owns the playlist (multi-file
  // imported audiobooks): the single-file document.filePath resolution must
  // stand down so it cannot shadow the section sources.
  const editionOwnsPlaylistRef = useRef(false);
  // Section id → resolved playable URL for staged filesystem paths.
  const resolvedSectionUrlsRef = useRef<Record<string, string>>({});
  const [resolvedSectionUrls, setResolvedSectionUrls] = useState<Record<string, string>>({});

  const [generationJob, setGenerationJob] = useState<GenerationJob | null>(null);

  // Load the document's Audio Edition once per document. A ready edition with
  // section audio takes over the playlist (parts = ready sections, chapters =
  // sections on the global timeline). Without an edition, a timed transcript
  // still yields a transcript-backed edition so hands-free capture works.
  useEffect(() => {
    let cancelled = false;
    setAudioEdition(null);
    setEditionLookupDone(false);
    setSectionAnchors([]);
    editionSectionIdsRef.current = [];
    editionReadySectionsRef.current = [];
    editionOwnsPlaylistRef.current = false;
    setResolvedSectionUrls({});

    // Check initial generation job for this document
    const initialJob = Object.values(useAudioEditionGenerationStore.getState().jobs).find(
      (j) => j.documentId === document.id
    );
    setGenerationJob(initialJob || null);

    const loadEdition = async () => {
      try {
        let edition = await getAudioEditionByDocument(document.id);
        if (cancelled) return;

        if (!edition) {
          const transcriptSegments =
            podcastTranscriptSegments.length > 0
              ? podcastTranscriptSegments
              : (transcript?.segments as any[] | undefined) ?? [];
          if (transcriptSegments.length > 0) {
            const total = getTotalDurationSeconds() ?? duration ?? 0;
            edition = await ensureTranscriptEdition({
              documentId: document.id,
              title: metadata.title || document.title,
              durationSec: total,
              segments: transcriptSegments,
              audioFilePath: document.filePath ?? null,
            });
          }
        }
        if (cancelled || !edition) return;

        setAudioEdition(edition);
        audioEditionRef.current = edition;

        const sections = (edition.sections ?? [])
          .slice()
          .sort((a, b) => a.sectionIndex - b.sectionIndex);
        const readySections = sections.filter(
          (s) => s.generationStatus === "ready" && (sectionAudioBlobCache.has(s.id) || s.audioFilePath)
        );
        editionSectionIdsRef.current = readySections.map((s) => s.id);
        editionReadySectionsRef.current = readySections;

        // Generated editions drive playback through the section playlist.
        // Transcript editions (single section) leave the existing source
        // machinery untouched — they only contribute anchors.
        if (
          edition.provider !== "transcript" &&
          readySections.length > 0
        ) {
          // The edition (e.g. a multi-file imported audiobook) now owns the
          // playlist: retire the single-file resolution of document.filePath
          // so it cannot shadow the section sources below.
          editionOwnsPlaylistRef.current = true;
          setPreparedPlaybackPath(null);
          setPreparedPlaybackSrc(null);

          // Playback working set (D7 / task 5.6): only the CURRENT section's
          // source must be live up front; further entries are resolved from
          // the section RECORDS on advance and prefetched across boundaries.
          // An N-section edition no longer pins N blob URLs — the LRU keeps
          // the live window bounded. Filesystem paths (imported sections) are
          // NOT usable as <audio src> directly — the async resolver effect
          // below turns them into media-server/local-media URLs.
          const sources = readySections.map((s, i) => {
            const live = !controllerBacked && i <= WORKING_SET_AHEAD ? getSectionAudioUrl(s.id) : undefined;
            return live || (isDirectPlaybackUrl(s.audioFilePath) ? (s.audioFilePath as string) : "") || "";
          });
          const durations = readySections.map((s) => s.durationSec || 0);
          setPartSources(sources);
          setMultiPartInfo({
            totalParts: sources.length,
            partFiles: sources,
            partDurations: durations,
          });

          let cumulative = 0;
          const editionChapters: AudiobookChapter[] = readySections.map((s, i) => {
            const chapter = {
              id: i + 1,
              title: s.title || `Section ${i + 1}`,
              startTime: cumulative,
            };
            cumulative += durations[i] || 0;
            return chapter;
          });
          setChapters(editionChapters);

          // Restore saved audio edition position if no explicit initial seek time is provided
          if (typeof initialSeekTime !== "number" || !Number.isFinite(initialSeekTime)) {
            const savedPos = await getAudioEditionPosition(edition.id, document.id);
            const editionKey: AudioSourceKey = isDirectAudioDocument(document)
              ? { profileKey, kind: "audiobook", sourceId: document.id }
              : { profileKey, kind: "audio_edition", sourceId: edition.id };
            const isActiveInOwner =
              controllerBacked &&
              sameAudioSourceKey(useAudioPlaybackStore.getState().snapshot?.sourceKey, editionKey);
            if (
              !isActiveInOwner &&
              savedPos &&
              savedPos.partIndex >= 0 &&
              savedPos.partIndex < readySections.length &&
              Number.isFinite(savedPos.timeInPart) &&
              savedPos.timeInPart >= 0
            ) {
              const targetPart = savedPos.partIndex;
              const targetTime = savedPos.timeInPart;
              if (targetPart !== currentPartIndexRef.current) {
                setCurrentPartIndex(targetPart);
                currentPartIndexRef.current = targetPart;
              }
              const displayTime = controllerBacked ? savedPos.globalTimeSec : targetTime;
              currentTimeRef.current = displayTime;
              setCurrentTime(displayTime);
              currentGlobalTimeRef.current = savedPos.globalTimeSec;
              if (!controllerBacked) {
                pendingSeekTimeRef.current = targetTime;
                const immediate = sources[targetPart] || getSectionAudioUrl(readySections[targetPart].id);
                if (immediate) {
                  if (audioRef.current) {
                    audioRef.current.src = immediate;
                    if (audioRef.current.readyState >= 1) {
                      audioRef.current.currentTime = targetTime;
                    }
                  }
                } else if (readySections[targetPart]?.audioFilePath) {
                  try {
                    const url = await resolveSectionPlaybackUrl(readySections[targetPart].audioFilePath!);
                    if (url) {
                      resolvedSectionUrlsRef.current[readySections[targetPart].id] = url;
                      setResolvedSectionUrls((prev) => ({ ...prev, [readySections[targetPart].id]: url }));
                      setPartSources((prev) => {
                        const next = [...prev];
                        next[targetPart] = url;
                        return next;
                      });
                      if (audioRef.current) {
                        audioRef.current.src = url;
                        if (audioRef.current.readyState >= 1) {
                          audioRef.current.currentTime = targetTime;
                        }
                      }
                    }
                  } catch (err) {
                    console.warn("[AudiobookViewer] Failed to resolve section source on resume:", err);
                  }
                }
              }
            }
          }
        }
      } catch (err) {
        console.warn("[AudiobookViewer] Failed to load audio edition:", err);
      } finally {
        if (!cancelled) {
          setEditionLookupDone(true);
        }
      }
    };

    void loadEdition();

    const unsub = useAudioEditionGenerationStore.subscribe((state, prevState) => {
      const job = Object.values(state.jobs).find((j) => j.documentId === document.id);
      const prevJob = Object.values(prevState.jobs).find((j) => j.documentId === document.id);
      setGenerationJob(job || null);

      if (
        (job && !prevJob) ||
        job?.status !== prevJob?.status ||
        job?.completedSections !== prevJob?.completedSections
      ) {
        void loadEdition();
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document.id]);

  // Section-local anchors for the part currently playing (design Decision 13:
  // ~hundreds of anchors per section, O(log n) resolution per press).
  useEffect(() => {
    const sectionId = editionSectionIdsRef.current[currentPartIndex];
    if (!sectionId) {
      setSectionAnchors([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const anchors = await getAudioEditionAnchors(sectionId);
        if (!cancelled) setSectionAnchors(anchors);
      } catch {
        if (!cancelled) setSectionAnchors([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentPartIndex, audioEdition?.id]);

  // Playback working set (D7 / task 5.6): resolve the section record at a
  // playlist index — the LRU-touched cache URL when live, a directly usable
  // URL (http/data), or the asynchronously resolved media-server URL for
  // filesystem paths (imported multi-file sections). Never materializes
  // anything new.
  const resolveSectionSourceAt = useCallback(
    (index: number): string => {
      const section = editionReadySectionsRef.current[index];
      if (!section) return "";
      return (
        getSectionAudioUrl(section.id) ||
        (isDirectPlaybackUrl(section.audioFilePath) ? section.audioFilePath : undefined) ||
        resolvedSectionUrlsRef.current[section.id] ||
        ""
      );
    },
    [],
  );

  // Async resolution for imported sections whose audioFilePath is a staged
  // filesystem path: <audio src> needs the loopback media server (desktop) or
  // the local-media resolver (native mobile), never the raw path. Resolved
  // URLs are cached per section id and patched into the playlist.
  useEffect(() => {
    if (controllerBacked || !multiPartInfo || !isTauri()) return;
    let cancelled = false;
    void (async () => {
      for (let ahead = 0; ahead <= WORKING_SET_AHEAD; ahead++) {
        const index = currentPartIndex + ahead;
        if (index < 0 || index >= multiPartInfo.totalParts) continue;
        const section = editionReadySectionsRef.current[index];
        if (!section?.audioFilePath) continue;
        if (getSectionAudioUrl(section.id)) continue;
        if (isDirectPlaybackUrl(section.audioFilePath)) continue;
        if (resolvedSectionUrlsRef.current[section.id]) continue;

        try {
          const url = isNativeMobile()
            ? (await resolveLocalMediaSource(section.audioFilePath, "audio")).src
            : await invokeCommand<string>("get_media_stream_url", { filePath: section.audioFilePath });
          if (cancelled || !url) continue;
          resolvedSectionUrlsRef.current[section.id] = url;
          setResolvedSectionUrls((prev) => ({ ...prev, [section.id]: url }));
          setPartSources((prev) => {
            if (prev[index] === url) return prev;
            const next = [...prev];
            next[index] = url;
            return next;
          });
        } catch (err) {
          console.warn(
            "[AudiobookViewer] Failed to resolve section source:",
            err instanceof Error ? err.message : err,
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [controllerBacked, currentPartIndex, multiPartInfo?.totalParts, resolvedSectionUrls]);

  // Prefetch across section boundaries: keep the current + next sections
  // live in the LRU (touched = most recent = never the eviction victim) and
  // patch their playlist entries so handleEnded finds a live source. This is
  // the "no gap at the boundary" half of the working set.
  useEffect(() => {
    if (controllerBacked || !multiPartInfo) return;
    setPartSources((prev) => {
      let changed = false;
      const next = [...prev];
      for (let ahead = 0; ahead <= WORKING_SET_AHEAD; ahead++) {
        const index = currentPartIndex + ahead;
        if (index < 0 || index >= multiPartInfo.totalParts) continue;
        const resolved = resolveSectionSourceAt(index);
        if (resolved && resolved !== next[index]) {
          next[index] = resolved;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [controllerBacked, currentPartIndex, multiPartInfo?.totalParts, resolveSectionSourceAt, resolvedSectionUrls]);

  // Listening session lifecycle: in controllerBacked mode, audioRuntime owns
  // session creation/touch/inactivity close across tab unmounts.
  const trackedListeningSession = useListeningSessionTracker({
    editionId: controllerBacked ? undefined : audioEdition?.id,
    isPlaying,
  });
  const listeningSession = controllerBacked
    ? (audioEdition?.id ? getActiveSession(audioEdition.id) : null)
    : trackedListeningSession;

  // Listen Later lazy prefetch (task 8.5): near the end of the current item,
  // start synthesizing the next queued item so playback continues without a
  // gap. Immediate mode already synthesizes everything up front.
  const prefetchGuardRef = useRef<string | null>(null);
  const listenLaterCount = useListenLaterStore((s) => s.queue.length);
  useEffect(() => {
    if ((controllerBacked && !isOwnerSource) || !isPlaying || !Number.isFinite(duration) || duration <= 0) return;
    const remaining = duration - currentTime;
    if (remaining > 60) return;

    const store = useListenLaterStore.getState();
    if (store.schedulerMode !== "lazy") return;
    const next = store.queue[store.currentIndex + 1];
    if (!next || next.isSynthesized || prefetchGuardRef.current === next.id) return;

    prefetchGuardRef.current = next.id;
    void store.ensureItemSynthesized(next);
  }, [controllerBacked, isOwnerSource, isPlaying, currentTime, duration]);

  // Source-provenance flashcard from the recent passage (task 7.6).
  const createFlashcardFromPassage = useCallback(async () => {
    const ctx = remoteMediaContextRef.current;
    const passage = resolveRecentPassage(
      ctx.anchors,
      ctx.currentTimestampSec,
      useSettingsStore.getState().settings.handsFreeStudy.captureWindow ?? 30,
      ctx.captureConfidence ?? "high"
    );
    if (!passage.text) {
      showInfo(t("viewer.flashcardNoPassage"), undefined);
      return;
    }
    try {
      await createLearningItem({
        document_id: document.id,
        item_type: "Qa",
        question: `What is the key insight from this passage?\n\n"${passage.text.slice(0, 180)}..."`,
        answer: passage.text,
        tags: ["audio-capture", "hands-free"],
      });
      showSuccess(t("viewer.flashcardCreated"), undefined);
    } catch (err) {
      console.error("[AudiobookViewer] flashcard creation failed:", err);
      showError(t("viewer.flashcardFailed"), err instanceof Error ? err.message : undefined);
    }
  }, [document.id, showInfo, showSuccess, showError, t]);

  const persistPosition = useCallback(
    async (timeInPart: number) => {
      const docId = documentIdRef.current;
      const globalSeconds = toGlobalSeconds(currentPartIndex, timeInPart);
      const rounded = Math.floor(globalSeconds);

      if (!Number.isFinite(rounded) || rounded < 0) return;
      if (Math.abs(rounded - lastSavedGlobalTimeRef.current) < 1) return;
      lastSavedGlobalTimeRef.current = rounded;

      const promises: Promise<any>[] = [];

      // 1. Save to document system (IR system)
      if (docId) {
        promises.push(updateDocumentProgressAuto(docId, rounded));
        promises.push(saveDocumentPosition(docId, timePosition(rounded, getTotalDurationSeconds())));
      }

      // 2. Save to podcast system (Podcast manager)
      if (episodeId) {
        promises.push(updateEpisodePosition(episodeId, timeInPart));
      }

      // 3. Save to audio edition position
      const currentEdition = audioEditionRef.current ?? audioEdition;
      if (currentEdition?.id && docId) {
        promises.push(
          saveAudioEditionPosition({
            editionId: currentEdition.id,
            documentId: docId,
            partIndex: currentPartIndexRef.current,
            timeInPart,
            globalTimeSec: globalSeconds,
            totalDurationSec: totalDurationSecondsRef.current ?? currentEdition.totalDurationSec ?? 0,
            updatedAt: Date.now(),
          })
        );
      }

      try {
        await Promise.all(promises);
      } catch (error) {
        console.warn("[AudiobookViewer] Failed to persist position:", error);
      }
    },
    [audioEdition, currentPartIndex, episodeId, getTotalDurationSeconds, toGlobalSeconds]
  );

  const loadSavedPosition = useCallback(async () => {
    let savedSeconds: number | null = null;

    try {
      const pos = await getDocumentPosition(document.id);
      if (pos?.type === "time" && typeof pos.seconds === "number") {
        savedSeconds = pos.seconds;
      }
    } catch (error) {
      console.warn("[AudiobookViewer] Failed to load saved position from position API:", error);
    }

    if (savedSeconds == null && typeof document.currentPage === "number") {
      savedSeconds = document.currentPage;
    }

    if (savedSeconds == null || !Number.isFinite(savedSeconds) || savedSeconds <= 0) {
      return;
    }

    if (controllerBacked) {
      const { partIndex } = fromGlobalSeconds(savedSeconds);
      if (multiPartInfo && partIndex !== currentPartIndex) {
        setCurrentPartIndex(partIndex);
      }
      setCurrentTime(savedSeconds);
      currentTimeRef.current = savedSeconds;
      currentGlobalTimeRef.current = savedSeconds;
      return;
    }

    const { partIndex, timeInPart } = fromGlobalSeconds(savedSeconds);
    if (multiPartInfo && partIndex !== currentPartIndex) {
      setCurrentPartIndex(partIndex);
    }
    
    // Immediate seek if possible, otherwise queue it
    if (audioRef.current && audioRef.current.readyState >= 1) {
      audioRef.current.currentTime = timeInPart;
      setCurrentTime(timeInPart);
      currentTimeRef.current = timeInPart;
    } else {
      pendingSeekTimeRef.current = timeInPart;
    }
  }, [controllerBacked, currentPartIndex, document.currentPage, document.id, fromGlobalSeconds, multiPartInfo]);

  // Keep a ref to the latest loadSavedPosition so the once-per-session restore
  // effect (below) can call it without re-running every time this callback is
  // recreated. The callback is recreated whenever document.currentPage changes
  // (its dep), and re-running the restore on every progress write is what drove
  // the save -> restore -> seek-back playback loop.
  loadSavedPositionRef.current = loadSavedPosition;

  // Reset seek retry count and last saved global time on episode/document change
  useEffect(() => {
    seekRetryCountRef.current = 0;
    lastSavedGlobalTimeRef.current = 0;
  }, [document.id, episodeId]);

  // Mount-time restore: seek to the saved playback position (or the podcast
  // episode position) and apply the persisted volume/playback rate. This must
  // run ONCE per playback session — it is intentionally NOT reactive to
  // `document.currentPage` or `loadSavedPosition`'s identity.
  //
  // Why: the 5s auto-save interval calls persistPosition -> updateDocumentProgressAuto,
  // which mutates document.currentPage in the store. If this effect depended on
  // document.currentPage (it previously did), every save would re-trigger the
  // restore, re-seeking the audio element BACKWARD to the just-saved position
  // ~1s later (the async DB round-trip latency). That produced a visible
  // "play ~6s, jump back ~2s, repeat forever" loop during playback.
  useEffect(() => {
    const sessionKey = `${document.id}:${episodeId ?? ""}:${remoteAudioUrl ?? ""}`;
    if (restoredSessionRef.current === sessionKey) return;
    restoredSessionRef.current = sessionKey;

    if (controllerBacked && viewerSourceKey && sameAudioSourceKey(useAudioPlaybackStore.getState().snapshot?.sourceKey, viewerSourceKey)) {
      return;
    }

    if (typeof initialSeekTime !== "number" || !Number.isFinite(initialSeekTime)) {
      if (!episodeId && (!controllerBacked || isDirectAudioDocument(document))) {
        void loadSavedPositionRef.current();
      }
    }

    // For podcast episodes, restore saved position
    if (episodeId) {
      void (async () => {
        try {
          const pos = await getEpisodePosition(episodeId);
          if (pos > 0) {
            if (controllerBacked) {
              if (!sameAudioSourceKey(useAudioPlaybackStore.getState().snapshot?.sourceKey, { profileKey, kind: "podcast", sourceId: episodeId })) {
                setCurrentTime(pos);
                currentTimeRef.current = pos;
                currentGlobalTimeRef.current = pos;
              }
            } else if (audioRef.current && audioRef.current.readyState >= 1) {
              audioRef.current.currentTime = pos;
              setCurrentTime(pos);
              currentTimeRef.current = pos;
              currentGlobalTimeRef.current = toGlobalSeconds(currentPartIndex, pos);
            } else {
              pendingSeekTimeRef.current = pos;
              setIsWaitingForSeek(true);
            }
          }
        } catch (err) {
          console.warn("[AudiobookViewer] Failed to load episode position:", err);
        }
      })();
    }

    const savedVolume = localStorage.getItem("audiobook-volume");
    if (savedVolume) {
      const parsedVol = parseFloat(savedVolume);
      setVolume(parsedVol);
      preMuteVolumeRef.current = parsedVol > 0 ? parsedVol : 1;
      if (!controllerBacked && audioRef.current) {
        audioRef.current.volume = parsedVol;
      }
    }

    const savedRate = localStorage.getItem("audiobook-rate");
    if (savedRate) {
      const parsedRate = parseFloat(savedRate);
      setPlaybackRate(parsedRate);
      if (!controllerBacked && audioRef.current) {
        audioRef.current.playbackRate = parsedRate;
      }
    }
    // Deliberately minimal: only re-run when the actual playback session
    // identity changes (different document / episode / source). Progress writes
    // and callback identity changes must NOT re-trigger the restore.
  }, [
    controllerBacked,
    document,
    episodeId,
    profileKey,
    remoteAudioUrl,
    initialSeekTime,
    currentPartIndex,
    toGlobalSeconds,
    viewerSourceKey,
  ]);
  
  // Listening statistics accumulator (batched to prevent localStorage thrashing and React re-renders)
  const flushListeningTime = useCallback(() => {
    const seconds = pendingListeningSecondsRef.current;
    if (seconds <= 0) return;
    pendingListeningSecondsRef.current = 0;

    const key = "audiobook-listening-stats-summary";
    const raw = localStorage.getItem(key);
    let today = 0;
    let week = 0;
    let lastDate = new Date().toDateString();

    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        today = parsed.today || 0;
        week = parsed.week || 0;
        lastDate = parsed.lastDate || new Date().toDateString();
      } catch {
        // ignore
      }
    }

    const currentDate = new Date().toDateString();
    if (lastDate !== currentDate) {
      today = 0; // reset daily stats
    }

    today += seconds;
    week += seconds;

    const updated = { today, week, lastDate: currentDate };
    localStorage.setItem(key, JSON.stringify(updated));
  }, []);

  const accumulateListeningTime = useCallback((seconds: number) => {
    if (seconds <= 0) return;
    pendingListeningSecondsRef.current += seconds;
    if (pendingListeningSecondsRef.current >= 5) {
      flushListeningTime();
    }
  }, [flushListeningTime]);

  // Memoize all segments to avoid regex splitting and mapping transcripts on every timeupdate
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allSegments: any[] = useMemo(() => {
    if (isPodcast) {
      if (podcastTranscriptSegments.length > 0) {
        return podcastTranscriptSegments.map((s, i) => ({
          id: `pod-seg-${i}`,
          startTime: s.start || 0,
          endTime: s.end || 0,
          text: s.text,
          wordTimings: s.wordTimings,
        }));
      }
      if (podcastTranscriptText) {
        return podcastTranscriptText
          .split(/(?<=[.!?])\s+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((text, i) => ({ id: `pod-seg-${i}`, startTime: 0, endTime: 0, text }));
      }
      return [];
    }
    return transcript?.segments || documentTranscriptSegments || [];
  }, [
    isPodcast,
    podcastTranscriptSegments,
    podcastTranscriptText,
    transcript?.segments,
    documentTranscriptSegments,
  ]);

  const syncTranscriptAndSponsorBlockAtTime = useCallback((time: number, playingNow: boolean) => {
    const diff = time - lastTimeRef.current;
    if (playingNow && diff > 0 && diff < 5) {
      accumulateListeningTime(diff);
    }
    lastTimeRef.current = time;

    if (sponsorBlock.canSkip && sponsorBlockCuts && sponsorBlockCuts.length > 0) {
      for (const cut of sponsorBlockCuts) {
        if (time >= cut.cutStart && time <= cut.cutStart + 1.5) {
          if (!notifiedCutsRef.current.has(cut.uuid)) {
            notifiedCutsRef.current.add(cut.uuid);
            setSkipNotification({
              category: cut.category,
              savedSeconds: Math.round(cut.originalEnd - cut.originalStart),
              undoable: false,
            });
            if (skipNotificationTimeoutRef.current) clearTimeout(skipNotificationTimeoutRef.current);
            skipNotificationTimeoutRef.current = setTimeout(() => {
              setSkipNotification(null);
            }, 4000);
          }
        }
      }
    }

    if (!controllerBacked && sponsorBlock.canSkip && sponsorBlockSegments && sponsorBlockSegments.length > 0) {
      for (const segment of sponsorBlockSegments) {
        const [start, end] = segment.segment;
        if (time >= start && time < end) {
          if (!skippedSegmentsRef.current.has(segment.UUID) && !temporarilyDisabledSegmentsRef.current.has(segment.UUID)) {
            skippedSegmentsRef.current.add(segment.UUID);
            if (audioRef.current) {
              audioRef.current.currentTime = end;
            }
            setCurrentTime(end);
            currentTimeRef.current = end;
            setSkipNotification({
              category: segment.category,
              savedSeconds: Math.round(end - start),
              originalStart: start,
              originalEnd: end,
              undoable: true,
            });
            if (skipNotificationTimeoutRef.current) clearTimeout(skipNotificationTimeoutRef.current);
            skipNotificationTimeoutRef.current = setTimeout(() => {
              setSkipNotification(null);
            }, 4000);
            break;
          }
        }
      }
    }

    if (!controllerBacked && audioRef.current && skipPodcastAdAtTime(audioRef.current, time, 0.120)) {
      return;
    }

    if (allSegments.length > 0) {
      const checkTime = sponsorBlockCuts.length > 0
        ? mapCutTimeToOriginalTime(time, sponsorBlockCuts)
        : time;
      const segment = allSegments.find((s) => {
        const start = s.startTime ?? s.start_ms / 1000;
        const end = s.endTime ?? s.end_ms / 1000;
        return checkTime >= start && checkTime < end;
      });
      const id = segment ? (segment.id || `seg-${allSegments.indexOf(segment)}`) : null;
      if (id && id !== activeSegmentId) {
        setActiveSegmentId(id);
        const element = window.document.getElementById(`segment-${id}`);
        const container = transcriptRef.current;
        if (element && container && showTranscript) {
          const containerRect = container.getBoundingClientRect();
          const elementRect = element.getBoundingClientRect();
          const relativeTop = elementRect.top - containerRect.top + container.scrollTop;
          const targetScrollTop = relativeTop - (containerRect.height / 2) + (elementRect.height / 2);
          const padding = 50;
          const isAbove = elementRect.top < containerRect.top + padding;
          const isBelow = elementRect.bottom > containerRect.bottom - padding;
          if (isAbove || isBelow) {
            container.scrollTo({ top: targetScrollTop, behavior: "smooth" });
          }
        }
      }
    }
  }, [
    accumulateListeningTime,
    activeSegmentId,
    allSegments,
    audioRef,
    controllerBacked,
    showTranscript,
    skipPodcastAdAtTime,
    sponsorBlock.canSkip,
    sponsorBlockCuts,
    sponsorBlockSegments,
  ]);

  const syncTimeEffectsRef = useRef(syncTranscriptAndSponsorBlockAtTime);
  syncTimeEffectsRef.current = syncTranscriptAndSponsorBlockAtTime;
  const publicCallbacksRef = useRef({ onTimeUpdate, onDurationChange, onEpisodeEnded });
  publicCallbacksRef.current = { onTimeUpdate, onDurationChange, onEpisodeEnded };
  const controllerIntentTokenRef = useRef("");

  useEffect(() => {
    if (!controllerBacked || !viewerSourceKey) return;
    if (!episodeId && !isDirectAudioDocument(document) && !editionLookupDone) return;
    const hasExplicitSeek = typeof initialSeekTime === "number" && Number.isFinite(initialSeekTime);
    const token = JSON.stringify([viewerSourceSignature, hasExplicitSeek ? initialSeekTime : null, Boolean(autoPlayOnOpen)]);
    if (controllerIntentTokenRef.current === token) return;
    const previousToken = controllerIntentTokenRef.current;
    controllerIntentTokenRef.current = token;

    const activeSnapshot = useAudioPlaybackStore.getState().snapshot;
    if (sameAudioSourceKey(activeSnapshot?.sourceKey, viewerSourceKey)) {
      if (previousToken && hasExplicitSeek) {
        void runAudioAction(async (owner) => {
          await owner.seekTo(Math.max(0, initialSeekTime!));
          if (autoPlayOnOpen) await owner.play();
        });
      }
      return;
    }

    if (!autoPlayOnOpen && !hasExplicitSeek) return;
    const hadActiveSession = activeSnapshot !== null;
    setControllerAttemptedSourceSig(viewerSourceSignature);
    void runAudioAction(async (owner) => {
      const savedRateRaw = !hadActiveSession ? localStorage.getItem("audiobook-rate") : null;
      const savedVolumeRaw = !hadActiveSession ? localStorage.getItem("audiobook-volume") : null;
      await owner.load(viewerSourceKey, {
        intent: autoPlayOnOpen ? "play" : "paused",
        explicitPosition: hasExplicitSeek ? Math.max(0, initialSeekTime!) : undefined,
        queue: queueKeys,
      });
      if (savedRateRaw) {
        const parsedRate = parseFloat(savedRateRaw);
        if (Number.isFinite(parsedRate) && parsedRate >= 0.5 && parsedRate <= 3) {
          await owner.setRate(parsedRate);
        }
      }
      if (savedVolumeRaw) {
        const parsedVol = parseFloat(savedVolumeRaw);
        if (Number.isFinite(parsedVol) && parsedVol >= 0 && parsedVol <= 1) {
          await owner.setVolume(parsedVol);
        }
      }
    });
  }, [
    autoPlayOnOpen,
    controllerBacked,
    document,
    editionLookupDone,
    episodeId,
    initialSeekTime,
    queueKeys,
    viewerSourceKey,
    viewerSourceSignature,
  ]);

  const tRef = useRef(t);
  tRef.current = t;
  const viewerSourceKeyRef = useRef(viewerSourceKey);
  viewerSourceKeyRef.current = viewerSourceKey;

  useEffect(() => {
    const targetKey = viewerSourceKeyRef.current;
    if (!controllerBacked || !targetKey) return;
    let prevPos: number | undefined;
    let prevDuration: number | undefined;
    let endedSessionId: string | undefined;

    const syncFromOwner = () => {
      const storeState = useAudioPlaybackStore.getState();
      const snap = storeState.snapshot;
      if (!snap || !sameAudioSourceKey(snap.sourceKey, targetKey)) {
        setIsPlaying(false);
        return;
      }
      const playingNow = snap.playIntent && snap.state !== "error" && snap.state !== "ended";
      setIsPlaying(playingNow);
      setOwnerTimeInPart(snap.timeInPart);
      if (currentPartIndexRef.current !== snap.partIndex) {
        currentPartIndexRef.current = snap.partIndex;
        setCurrentPartIndex(snap.partIndex);
      }
      setCurrentTime(snap.positionSec);
      currentTimeRef.current = snap.positionSec;
      currentGlobalTimeRef.current = snap.globalPositionSec ?? snap.positionSec;
      if (snap.positionSec !== prevPos) {
        prevPos = snap.positionSec;
        publicCallbacksRef.current.onTimeUpdate?.(snap.positionSec);
        syncTimeEffectsRef.current(snap.positionSec, playingNow);
      }
      if (snap.durationSec !== null && Number.isFinite(snap.durationSec) && snap.durationSec > 0) {
        setDuration(snap.durationSec);
        durationRef.current = snap.durationSec;
        if (snap.durationSec !== prevDuration) {
          prevDuration = snap.durationSec;
          publicCallbacksRef.current.onDurationChange?.(snap.durationSec);
        }
      }
      setPlaybackRate(snap.playbackRate);
      setVolume(snap.volume);
      setIsMuted(snap.volume === 0);
      if (snap.volume > 0) preMuteVolumeRef.current = snap.volume;
      setSleepTimer((prev) => {
        if (snap.sleepDeadlineMs === null) return null;
        if (prev && prev.endTime === snap.sleepDeadlineMs) return prev;
        return { mode: prev?.mode ?? "time", endTime: snap.sleepDeadlineMs };
      });
      if (snap.error) {
        const nextKind = snap.error.code === "unsupported_codec" ? "codec" : "source";
        const nextMessage = `${tRef.current("viewer.unableToLoadAudio")}: ${snap.error.message}`;
        setPlaybackError((prev) =>
          prev && prev.kind === nextKind && prev.message === nextMessage
            ? prev
            : { kind: nextKind, message: nextMessage },
        );
      } else {
        setPlaybackError(null);
      }
      if (snap.state === "ended" && endedSessionId !== snap.metadata.sessionId) {
        endedSessionId = snap.metadata.sessionId;
        if (episodeId && !snap.queue?.length) {
          publicCallbacksRef.current.onEpisodeEnded?.();
        }
      }
    };

    syncFromOwner();
    return useAudioPlaybackStore.subscribe(syncFromOwner);
  }, [controllerBacked, episodeId, viewerSourceSignature]);

  useEffect(() => {
    if (!controllerBacked) return;
    if (!isOwnerSource && controllerAttemptedSourceSig === viewerSourceSignature && ownerControlError) {
      const nextMessage = `${tRef.current("viewer.unableToLoadAudio")}: ${ownerControlError}`;
      setPlaybackError((prev) =>
        prev && prev.kind === "source" && prev.message === nextMessage
          ? prev
          : { kind: "source", message: nextMessage },
      );
    }
  }, [controllerAttemptedSourceSig, controllerBacked, isOwnerSource, ownerControlError, viewerSourceSignature]);

  const handleTimeUpdate = useCallback((event?: SyntheticEvent<HTMLAudioElement>) => {
    const audio = event?.currentTarget ?? audioRef.current;
    if (audio) {
      const time = audio.currentTime;
      setCurrentTime(time);
      currentTimeRef.current = time;
      currentGlobalTimeRef.current = toGlobalSeconds(currentPartIndex, time);
      onTimeUpdate?.(toGlobalSeconds(currentPartIndex, time));
      syncTranscriptAndSponsorBlockAtTime(time, isPlaying);

      if (audio.buffered.length > 0) {
        setBuffered(audio.buffered.end(audio.buffered.length - 1));
      }
    }
  }, [audioRef, currentPartIndex, isPlaying, onTimeUpdate, syncTranscriptAndSponsorBlockAtTime, toGlobalSeconds]);
  
  const [isWaitingForSeek, setIsWaitingForSeek] = useState(false);
  const seekRetryCountRef = useRef(0);

  const seek = useCallback((time: number) => {
    const clamped = Math.max(0, Math.min(durationRef.current || duration || time, time));

    const resetSponsorBlockPast = (targetSec: number) => {
      if (sponsorBlockCuts.length > 0) {
        sponsorBlockCuts.forEach(cut => {
          if (targetSec < cut.cutStart) {
            notifiedCutsRef.current.delete(cut.uuid);
          }
        });
      }
      if (sponsorBlockSegments.length > 0) {
        sponsorBlockSegments.forEach(seg => {
          if (targetSec < seg.segment[0]) {
            skippedSegmentsRef.current.delete(seg.UUID);
            temporarilyDisabledSegmentsRef.current.delete(seg.UUID);
          }
        });
      }
    };

    if (controllerBacked) {
      if (!viewerSourceKey) return;
      setCurrentTime(clamped);
      currentTimeRef.current = clamped;
      currentGlobalTimeRef.current = clamped;
      resetSponsorBlockPast(clamped);
      setControllerAttemptedSourceSig(viewerSourceSignature);
      void runAudioAction(async (owner) => {
        if (sameAudioSourceKey(owner.getSnapshot()?.sourceKey, viewerSourceKey)) {
          await owner.seekTo(clamped);
        } else {
          await owner.load(viewerSourceKey, {
            intent: "paused",
            explicitPosition: clamped,
            queue: queueKeys,
          });
        }
      });
      return;
    }

    if (!audioRef.current) return;

    try {
      audioRef.current.currentTime = clamped;

      // Optimistically update UI — the actual position will be confirmed
      // by the 'seeked' event / handleTimeUpdate
      setCurrentTime(clamped);
      currentTimeRef.current = clamped;
      currentGlobalTimeRef.current = toGlobalSeconds(currentPartIndex, clamped);
      seekRetryCountRef.current = 0;
      setIsWaitingForSeek(false);

      resetSponsorBlockPast(clamped);
    } catch (err) {
      console.error("[AudiobookViewer] Seek error:", err);
      pendingSeekTimeRef.current = clamped;
      setIsWaitingForSeek(true);
    }
  }, [controllerBacked, currentPartIndex, duration, queueKeys, sponsorBlockCuts, sponsorBlockSegments, toGlobalSeconds, viewerSourceKey, viewerSourceSignature]);

  const attemptPendingSeek = useCallback(() => {
    if (pendingSeekTimeRef.current != null && audioRef.current) {
      const target = pendingSeekTimeRef.current;
      
      let isSeekable = false;
      for (let i = 0; i < audioRef.current.seekable.length; i++) {
        if (target >= audioRef.current.seekable.start(i) && target <= audioRef.current.seekable.end(i)) {
          isSeekable = true;
          break;
        }
      }

      if (isSeekable || audioRef.current.readyState >= 1) {
        pendingSeekTimeRef.current = null;
        seek(target);
      } else if (audioRef.current.readyState > 0) {
        seekRetryCountRef.current++;
        if (seekRetryCountRef.current > 50) { // Limit retries
          console.warn("[AudiobookViewer] Seek retry limit reached. User might need to play first.");
          pendingSeekTimeRef.current = null;
          setIsWaitingForSeek(false);
        }
      }
    }
  }, [seek]);

  useEffect(() => {
    const onLanguageReplay = (event: Event) => {
      const detail = (event as CustomEvent<{ documentId?: string; mediaId?: string; startMs?: number; endMs?: number }>).detail;
      if (!detail || detail.documentId !== document.id || typeof detail.startMs !== "number" || typeof detail.endMs !== "number") return;
      const targetGlobalSeconds = Math.max(0, detail.startMs / 1000);
      if (controllerBacked) {
        if (!viewerSourceKey) return;
        setControllerAttemptedSourceSig(viewerSourceSignature);
        void runAudioAction(async (owner) => {
          if (sameAudioSourceKey(owner.getSnapshot()?.sourceKey, viewerSourceKey)) {
            await owner.seekTo(targetGlobalSeconds);
            await owner.play();
          } else {
            await owner.load(viewerSourceKey, {
              intent: "play",
              explicitPosition: targetGlobalSeconds,
              queue: queueKeys,
            });
          }
        });
        return;
      }
      const { partIndex, timeInPart } = fromGlobalSeconds(targetGlobalSeconds);
      if (multiPartInfo && partIndex !== currentPartIndex) {
        setCurrentPartIndex(partIndex);
        pendingSeekTimeRef.current = timeInPart;
        setIsWaitingForSeek(true);
        return;
      }
      seek(timeInPart);
      void audioRef.current?.play().catch(() => undefined);
    };
    window.addEventListener("plethora-language-original-audio-range", onLanguageReplay);
    return () => window.removeEventListener("plethora-language-original-audio-range", onLanguageReplay);
  }, [audioRef, controllerBacked, currentPartIndex, document.id, fromGlobalSeconds, multiPartInfo, queueKeys, seek, viewerSourceKey, viewerSourceSignature]);

  const publishAudioDuration = (audio: HTMLAudioElement | null) => {
    const mediaDuration = getFiniteMediaDuration(audio?.duration ?? Number.NaN);
    const metadataDuration = getFiniteMediaDuration(Number(metadata.duration));
    const resolvedDuration = mediaDuration ?? metadataDuration;
    if (resolvedDuration === null) return;
    setDuration(resolvedDuration);
    durationRef.current = resolvedDuration;
    onDurationChange?.(resolvedDuration);
  };

  const handleLoadedMetadata = () => {
    const audio = audioRef.current;
    if (audio) {
      publishAudioDuration(audio);
      setPlaybackError(null);
      logAudiobookDiagnostic("playback", {
        documentId: document.id,
        filePath: document.filePath,
        status: "metadata",
        elapsedMs: Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : undefined,
      });
      attemptPendingSeek();
      skipPodcastAdAtTime(audio, audio.currentTime, 0);

      if (
        (autoPlayOnOpen && appliedInitialSeekRef.current === `${document.id}:${initialSeekTime}`) ||
        pendingAutoplayAfterDownloadRef.current
      ) {
        pendingAutoplayAfterDownloadRef.current = false;
        audio.play().catch(() => {
          setIsPlaying(false);
        });
      }
    }
  };

  const handleDurationChange = (event: SyntheticEvent<HTMLAudioElement>) => {
    publishAudioDuration(event.currentTarget);
  };

  // Some WebKit builds can play an M4B while exposing 0/NaN/Infinity for the
  // media duration. The parsed container metadata is a safe interim timeline
  // until the media element publishes a finite runtime duration.
  useEffect(() => {
    if (durationRef.current > 0) return;
    publishAudioDuration(audioRef.current);
  }, [metadata.duration]);

  const handleCanPlay = () => {
    setPlaybackError(null);
    logAudiobookDiagnostic("playback", {
      documentId: document.id,
      filePath: document.filePath,
      status: "canplay",
    });
  };

  const handleStalled = () => {
    logAudiobookDiagnostic("playback", {
      documentId: document.id,
      filePath: document.filePath,
      status: "stalled",
    }, "warn");
  };
  
  const handleProgress = () => {
    if (isWaitingForSeek) {
      attemptPendingSeek();
    }
  };
  
  const handleEnded = () => {
    if (multiPartInfo && currentPartIndex < multiPartInfo.partFiles.length - 1) {
      const nextPartIndex = currentPartIndex + 1;
      setCurrentPartIndex(nextPartIndex);
      currentPartIndexRef.current = nextPartIndex;
      currentTimeRef.current = 0;
      currentGlobalTimeRef.current = toGlobalSeconds(nextPartIndex, 0);

      const currentEdition = audioEditionRef.current ?? audioEdition;
      if (currentEdition?.id && document.id) {
        void saveAudioEditionPosition({
          editionId: currentEdition.id,
          documentId: document.id,
          partIndex: nextPartIndex,
          timeInPart: 0,
          globalTimeSec: toGlobalSeconds(nextPartIndex, 0),
          totalDurationSec: totalDurationSecondsRef.current ?? currentEdition.totalDurationSec ?? 0,
          updatedAt: Date.now(),
        });
      }

      // Load next part - audio element will auto-play if it was playing.
      // Working-set resolution (5.6): re-resolve from the section record —
      // the prefetched entry is normally live, but a revoked LRU victim
      // falls back to the section's recorded path instead of a dead URL.
      if (audioRef.current) {
        audioRef.current.src = resolveSectionSourceAt(nextPartIndex) || partSources[nextPartIndex] || "";
        audioRef.current.load();
        audioRef.current.play().catch(() => {
          setIsPlaying(false);
        });
      }
      showInfo(t("viewer.nextPart"), t("viewer.playingPart", { current: nextPartIndex + 1, total: multiPartInfo.partFiles.length }));
      return;
    }

    // Listen Later auto-advance (task 8.1): the controller queue owns the next
    // edition when it is playing, so only the legacy element advances views here.
    const listenLater = useListenLaterStore.getState();
    if (!controllerBacked && listenLater.queue.length > 1 && listenLater.currentIndex < listenLater.queue.length - 1) {
      listenLater.nextTrack();
      const next = listenLater.queue[listenLater.currentIndex];
      if (next) {
        showInfo("Listen Later", `Up next: ${next.title}`);
        void import("../viewer/DocumentViewerWrapper").then(
          ({ DocumentViewer: PlayerTab }) => {
            void import("../../stores/tabsStore").then(({ useTabsStore }) => {
              useTabsStore.getState().addTab({
                title: next.title,
                icon: <Headphones className="w-4 h-4 text-primary" />,
                type: "document-viewer",
                content: PlayerTab,
                closable: true,
                data: {
                  documentId: next.documentId,
                  listenToEdition: true,
                  autoPlay: true,
                  initialJump: { kind: "audio", timeSeconds: 0 },
                },
              });
            });
          }
        );
        return;
      }
    }

    // Podcast episode: mark as played when it ends naturally
    if (episodeId) {
      void markEpisodePlayed(episodeId, true);
      onEpisodeEnded?.();
    }

    const currentEdition = audioEditionRef.current ?? audioEdition;
    if (currentEdition?.id && document.id) {
      const totalDur = totalDurationSecondsRef.current ?? currentEdition.totalDurationSec ?? 0;
      const lastPart = (multiPartInfo?.partFiles.length ?? 1) - 1;
      const finalPartDur = multiPartInfo?.partDurations[lastPart] ?? totalDur;
      void saveAudioEditionPosition({
        editionId: currentEdition.id,
        documentId: document.id,
        partIndex: Math.max(0, lastPart),
        timeInPart: finalPartDur,
        globalTimeSec: totalDur,
        totalDurationSec: totalDur,
        updatedAt: Date.now(),
      });
    }

    setIsPlaying(false);
    showInfo(t("viewer.audiobookFinished"), t("viewer.reachedTheEnd"));
  };
  
  // Go to specific part (for multi-part books). Far sections outside the
  // resolved working set are resolved on demand — assigning an empty src
  // would fire a media error and latch the fallback machinery.
  const goToPart = (partIndex: number) => {
    if (!multiPartInfo || partIndex < 0 || partIndex >= multiPartInfo.partFiles.length) return;

    if (controllerBacked) {
      if (!viewerSourceKey) return;
      setCurrentPartIndex(partIndex);
      currentPartIndexRef.current = partIndex;
      setControllerAttemptedSourceSig(viewerSourceSignature);
      void runAudioAction(async (owner) => {
        if (sameAudioSourceKey(owner.getSnapshot()?.sourceKey, viewerSourceKey)) {
          await owner.selectChapter(partIndex);
        } else {
          await owner.load(viewerSourceKey, {
            intent: "play",
            explicitPosition: toGlobalSeconds(partIndex, 0),
            queue: queueKeys,
          });
        }
      });
      return;
    }

    setCurrentPartIndex(partIndex);
    currentPartIndexRef.current = partIndex;
    currentTimeRef.current = 0;
    currentGlobalTimeRef.current = toGlobalSeconds(partIndex, 0);

    const currentEdition = audioEditionRef.current ?? audioEdition;
    if (currentEdition?.id) {
      void saveAudioEditionPosition({
        editionId: currentEdition.id,
        documentId: document.id,
        partIndex,
        timeInPart: 0,
        globalTimeSec: toGlobalSeconds(partIndex, 0),
        totalDurationSec: totalDurationSecondsRef.current ?? currentEdition.totalDurationSec ?? 0,
        updatedAt: Date.now(),
      });
    }
    const immediate = resolveSectionSourceAt(partIndex) || partSources[partIndex];
    if (immediate) {
      if (audioRef.current) {
        audioRef.current.src = immediate;
        audioRef.current.load();
        audioRef.current.play().catch(() => {
          setIsPlaying(false);
        });
      }
      return;
    }
    const section = editionReadySectionsRef.current[partIndex];
    const rawPath = section?.audioFilePath;
    if (!rawPath) return;
    void (async () => {
      try {
        const url = await resolveSectionPlaybackUrl(rawPath);
        if (!url) return;
        resolvedSectionUrlsRef.current[section.id] = url;
        setResolvedSectionUrls((prev) => ({ ...prev, [section.id]: url }));
        setPartSources((prev) => {
          if (prev[partIndex] === url) return prev;
          const next = [...prev];
          next[partIndex] = url;
          return next;
        });
        if (audioRef.current && currentPartIndexRef.current === partIndex) {
          audioRef.current.src = url;
          audioRef.current.load();
          audioRef.current.play().catch(() => {
            setIsPlaying(false);
          });
        }
      } catch (err) {
        console.warn(
          "[AudiobookViewer] Failed to resolve section source for part jump:",
          err instanceof Error ? err.message : err,
        );
      }
    })();
  };
  
  const reportLegacyPlayback = (playing: boolean, finished = false) => {
    const element = audioRef.current;
    if (!element) return;
    reportSessionPlayback(playing, async () => {
      element.pause();
      await persistPosition(element.currentTime);
    }, episodeId ? [episodeId, document.id] : document.id, () => ({ seconds: element.currentTime, rate: element.playbackRate }), finished);
  };

  const handlePause = () => {
    setIsPlaying(false);
    flushListeningTime();
    if (audioRef.current) {
      void persistPosition(audioRef.current.currentTime);
      const currentEdition = audioEditionRef.current ?? audioEdition;
      const docId = documentIdRef.current;
      if (currentEdition?.id && docId) {
        const timeInPart = audioRef.current.currentTime;
        const globalSeconds = toGlobalSeconds(currentPartIndexRef.current, timeInPart);
        writeAudioEditionPositionSync({
          editionId: currentEdition.id,
          documentId: docId,
          partIndex: currentPartIndexRef.current,
          timeInPart,
          globalTimeSec: globalSeconds,
          totalDurationSec: totalDurationSecondsRef.current ?? currentEdition.totalDurationSec ?? 0,
          updatedAt: Date.now(),
        });
      }
    }
  };

  const getAudioMimeType = (path?: string) => {
    const ext = path?.split(".").pop()?.toLowerCase();
    switch (ext) {
      case "wav":
        return "audio/wav";
      case "m4a":
      case "m4b":
        return "audio/mp4";
      case "aac":
        return "audio/aac";
      case "ogg":
        return "audio/ogg";
      case "flac":
        return "audio/flac";
      case "opus":
        return "audio/opus";
      case "mp3":
      default:
        return "audio/mpeg";
    }
  };

  const loadFallbackAudioSource = useCallback(async (): Promise<boolean> => {
    if (hasTriedFallback) {
      showError(
        t("viewer.playbackFailed"),
        t("viewer.audioFormatNotSupported")
      );
      return false;
    }

    setHasTriedFallback(true);

    // On native mobile, reading the whole audio file into a JS byte array via
    // readDocumentFile() causes OutOfMemoryError for large files (a ~180MB
    // podcast allocates a fixed ~189MB Uint8Array and blows the 512MB Java
    // heap). Instead, hand the <audio> element a URL served by the local
    // streaming media server (src-tauri/src/media_server.rs), which honours
    // HTTP Range requests so the WebView only fetches the bytes it needs.
    // This mirrors the strategy already used by localMediaSource.ts on mobile.

    // For podcast episodes with a remote URL, fall back gracefully between remote and local.
    if (isTauri() && remoteAudioUrl && episodeId) {
      try {
        const currentSrc = audioRef.current?.currentSrc || audioRef.current?.src || "";
        const isLocalFailed = Boolean(
          podcastLocalSrc ||
          currentSrc.includes("127.0.0.1") ||
          currentSrc.startsWith("blob:") ||
          (document.filePath && currentSrc.includes(encodeURIComponent(document.filePath)))
        );

        if (isLocalFailed) {
          // The local loopback stream failed. Fall back immediately to the
          // canonical HTTPS remote stream so playback continues seamlessly.
          console.log("[AudiobookViewer] Local playback failed; falling back to remote audio stream:", remoteAudioUrl);
          setPodcastLocalSrc(null);
          setFallbackSrc(remoteAudioUrl);
          return true;
        }

        showInfo(t("viewer.loadingAudio"), t("viewer.directPlaybackFailed"));
        let localPath = await getDownloadedEpisodePath(episodeId);
        if (!localPath) {
          localPath = await downloadEpisodeAudio(episodeId, remoteAudioUrl, undefined);
        }

        if (localPath) {
          // Mobile: stream via the local media server (Range requests, bounded memory).
          if (isNativeMobile()) {
            try {
              const streamUrl = await invokeCommand<string>("get_media_stream_url", { filePath: localPath });
              if (streamUrl) {
                setFallbackSrc((prev) => {
                  if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
                  return streamUrl;
                });
                return true;
              }
            } catch (streamErr) {
              console.warn("[AudiobookViewer] Mobile stream fallback failed, trying remote stream:", streamErr);
            }
          } else {
            // Desktop: stream via the native media server by default; the
            // bounded whole-file fallback caps materialization (task 5.5).
            try {
              const src = await loadDesktopAudioSource(localPath);
              setFallbackSrc((prev) => {
                if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
                return src;
              });
              return true;
            } catch (blobErr) {
              console.warn("[AudiobookViewer] Local desktop audio fallback failed, falling back to streaming:", blobErr);
            }
          }
        }

        // Streaming fallback
        setFallbackSrc(remoteAudioUrl);
        return true;
      } catch (err) {
        console.error("[AudiobookViewer] Podcast fallback failed:", err);
        // Last resort: try streaming remote URL directly
        setFallbackSrc(remoteAudioUrl);
        return true;
      }
    }

    const isDirectAudio = isDirectAudioDocument(document);
    const playbackFilePath = preparedPlaybackPath || (isDirectAudio ? document.filePath : null);
    const isRemotePath = playbackFilePath?.startsWith("http://") || playbackFilePath?.startsWith("https://") || playbackFilePath?.startsWith("data:");

    if (!isTauri() || !playbackFilePath || isRemotePath) {
      if (!isDirectAudio && !audioEdition) {
        showError(t("viewer.playbackFailed"), "This document requires an Audio Edition to be generated before playback.");
      } else {
        showError(t("viewer.playbackFailed"), t("viewer.unableToLoadAudio"));
      }
      return false;
    }

    try {
      showInfo(t("viewer.loadingAudio"), t("viewer.directPlaybackFailed"));

      // Mobile: stream via the local media server to avoid loading the whole
      // file into the Java heap. readDocumentFile() on a large audiobook/
      // podcast reliably OOMs Android (see media_server.rs module docs).
      if (isNativeMobile()) {
        const streamUrl = await invokeCommand<string>("get_media_stream_url", { filePath: playbackFilePath });
        if (streamUrl) {
          setFallbackSrc((prev) => {
            if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
            return streamUrl;
          });
          return true;
        }
        throw new Error("media server unavailable");
      }

      // Desktop (incl. macOS): stream by default; the whole-file fallback is
      // bounded at 256 MiB by the backend before materialization (task 5.5).
      const src = await loadDesktopAudioSource(playbackFilePath);
      setFallbackSrc((prev) => {
        if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
        return src;
      });
      return true;
    } catch (err) {
      showError(
        t("viewer.playbackFailed"),
        err instanceof Error ? err.message : t("viewer.unableToLoadAudio")
      );
      return false;
    }
  }, [document.filePath, episodeId, hasTriedFallback, preparedPlaybackPath, remoteAudioUrl, showError, showInfo, t]);

  // Playback controls
  const playbackSource = fallbackSrc || podcastLocalSrc || remoteAudioUrl || preparedPlaybackSrc ||
    (!isTauri() && isDirectAudioDocument(document) ? fileContent : undefined) ||
    (multiPartInfo ? partSources[currentPartIndex] : undefined);

  const sessionAudioTabId = useSessionAudioTabId();
  const togglePlay = async () => {
    if (controllerBacked) {
      if (!viewerSourceKey) {
        if (generationJob && generationJob.status === "generating") {
          showInfo(
            "Synthesizing Audio",
            `Generating audio edition (${generationJob.completedSections} of ${generationJob.totalSections} sections ready). Playback will be available shortly.`,
          );
        } else if (!isDirectAudioDocument(document)) {
          showInfo(
            "Audio Edition Required",
            "Audio has not been generated for this document yet. Create an audio edition to start listening.",
          );
        } else {
          showError(t("viewer.playbackFailed"), t("viewer.unableToLoadAudio"));
        }
        return;
      }
      setControllerAttemptedSourceSig(viewerSourceSignature);
    const claimSessionAudio = captureSessionAudio(sessionAudioTabId);
      await runAudioAction(async (owner) => {
        if (sameAudioSourceKey(owner.getSnapshot()?.sourceKey, viewerSourceKey)) {
          await owner.toggle();
        } else {
          const hadActive = owner.getSnapshot() !== null;
          await owner.load(viewerSourceKey, { intent: "play", queue: queueKeys });
          if (!hadActive) {
            const savedRateRaw = localStorage.getItem("audiobook-rate");
            if (savedRateRaw) {
              const parsedRate = parseFloat(savedRateRaw);
              if (Number.isFinite(parsedRate) && parsedRate >= 0.5 && parsedRate <= 3) {
                await owner.setRate(parsedRate);
              }
            }
            const savedVolRaw = localStorage.getItem("audiobook-volume");
            if (savedVolRaw) {
              const parsedVol = parseFloat(savedVolRaw);
              if (Number.isFinite(parsedVol) && parsedVol >= 0 && parsedVol <= 1) {
                await owner.setVolume(parsedVol);
              }
            }
          }
        }
        claimSessionAudio(owner, viewerSourceKey);
      });
      return;
    }
    if (isDownloading) {
      shouldPlayAfterDownloadRef.current = !shouldPlayAfterDownloadRef.current;
      setIsPlaying(shouldPlayAfterDownloadRef.current);
      return;
    }
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        const audioDuration = durationRef.current || duration || audioRef.current.duration || 0;
        const isNearEnd = audioDuration > 0 && audioRef.current.currentTime >= audioDuration - 1;
        if (audioRef.current.ended || isNearEnd) {
          audioRef.current.currentTime = 0;
          setCurrentTime(0);
          currentTimeRef.current = 0;
        }

        if (!playbackSource) {
          if (generationJob && generationJob.status === "generating") {
            showInfo(
              "Synthesizing Audio",
              `Generating audio edition (${generationJob.completedSections} of ${generationJob.totalSections} sections ready). Playback will be available shortly.`
            );
          } else if (!isDirectAudioDocument(document)) {
            showInfo(
              "Audio Edition Required",
              "Audio has not been generated for this document yet. Create an audio edition to start listening."
            );
          } else {
            showError(t("viewer.playbackFailed"), t("viewer.unableToLoadAudio"));
          }
          return;
        }

        const hasAudioSrcAttached = Boolean(
          audioRef.current.src || audioRef.current.currentSrc
        );
        if (!hasAudioSrcAttached) {
          return;
        }

        try {
          await audioRef.current.play();
        } catch (err) {
          console.error('[AudiobookViewer] Play error:', err);
          const isNotSupportedError = 
            (err instanceof DOMException && err.name === "NotSupportedError") ||
            (err instanceof Error && err.name === "NotSupportedError") ||
            (typeof err === "object" && err !== null && "name" in err && err.name === "NotSupportedError") ||
            String(err).includes("NotSupportedError");

          if (isNotSupportedError) {
            if (fallbackAttemptedRef.current) {
              setPlaybackError({ kind: "codec", message: t("viewer.audioFormatNotSupported") });
              return;
            }
            fallbackAttemptedRef.current = true;
            pendingAutoplayAfterFallbackRef.current = true;
            const loadedFallback = await loadFallbackAudioSource();
            if (!loadedFallback) {
              pendingAutoplayAfterFallbackRef.current = false;
              setPlaybackError({ kind: "codec", message: t("viewer.audioFormatNotSupported") });
            }
            return;
          }
          showError(
            t("viewer.playbackFailed"),
            err instanceof Error ? err.message : t("viewer.unableToLoadAudio")
          );
        }
      }
    } else {
      console.warn('[AudiobookViewer] No audio ref');
    }
  };

  const handleAudioError = async () => {
    const error = audioRef.current?.error;
    const src = audioRef.current?.currentSrc || audioRef.current?.src;
    const kind = classifyAudiobookPlaybackError(error?.code);
    const message = kind === "codec"
      ? t("viewer.audioFormatNotSupported")
      : t("viewer.unableToLoadAudio");
    console.error("[AudiobookViewer] Audio error:", { code: error?.code, message: error?.message, src, kind });
    logAudiobookDiagnostic("playback", {
      documentId: document.id,
      filePath: document.filePath,
      status: "error",
      mediaErrorCode: error?.code ?? "unknown",
      message: error?.message || message,
    }, "error");

    // A failed fallback can emit the same error again. Keep this finite so a
    // broken local stream cannot leave the viewer retrying forever while the
    // user sees an apparently permanent loading state.
    if (fallbackAttemptedRef.current) {
      setIsPlaying(false);
      setPlaybackError({ kind, message });
      pendingAutoplayAfterFallbackRef.current = false;
      return;
    }

    fallbackAttemptedRef.current = true;
    pendingAutoplayAfterFallbackRef.current = true;
    const loadedFallback = await loadFallbackAudioSource();
    if (!loadedFallback) {
      pendingAutoplayAfterFallbackRef.current = false;
      setPlaybackError({ kind, message });
    }
  };

  const retryPlayback = useCallback(() => {
    fallbackAttemptedRef.current = false;
    setHasTriedFallback(false);
    setPlaybackError(null);
    setFallbackSrc(null);
    // Re-run source preparation (get_media_stream_url) so the retry either
    // recovers a now-available source or re-surfaces the error.
    setRetryAttempt((attempt) => attempt + 1);
    if (controllerBacked) {
      if (viewerSourceKey) {
        setControllerAttemptedSourceSig(viewerSourceSignature);
        void runAudioAction((owner) =>
          owner.load(viewerSourceKey, { intent: "play", queue: queueKeys }),
        );
      }
      return;
    }
    window.setTimeout(() => {
      const audio = audioRef.current;
      if (!audio) return;
      audio.load();
      void audio.play().catch((error) => {
        console.warn("[AudiobookViewer] Retry playback failed:", error);
      });
    }, 0);
  }, [audioRef, controllerBacked, queueKeys, viewerSourceKey, viewerSourceSignature]);

  useEffect(() => {
    if (typeof initialSeekTime !== "number" || !Number.isFinite(initialSeekTime)) return;

    const key = `${document.id}:${initialSeekTime}`;
    if (appliedInitialSeekRef.current === key) return;
    appliedInitialSeekRef.current = key;

    const { partIndex, timeInPart } = fromGlobalSeconds(Math.max(0, initialSeekTime));
    setShowTranscript(true);
    if (initialTranscriptSegmentId) {
      setActiveSegmentId(initialTranscriptSegmentId);
    }

    if (controllerBacked) return;

    if (multiPartInfo && partIndex !== currentPartIndex) {
      setCurrentPartIndex(partIndex);
    }

    pendingSeekTimeRef.current = timeInPart;
    attemptPendingSeek();
  }, [
    attemptPendingSeek,
    controllerBacked,
    currentPartIndex,
    document.id,
    fromGlobalSeconds,
    initialSeekTime,
    initialTranscriptSegmentId,
    multiPartInfo,
  ]);
  useEffect(() => {
    if (!showTranscript || !initialTranscriptSegmentId) return;

    window.setTimeout(() => {
      const element = globalThis.document.getElementById(`segment-${initialTranscriptSegmentId}`);
      element?.scrollIntoView?.({ block: "center" });
    }, 0);
  }, [documentTranscriptSegments.length, initialTranscriptSegmentId, showTranscript, transcript?.segments?.length]);

  useEffect(() => {
    if (controllerBacked) return;
    const handleBeforeUnload = () => {
      const currentEdition = audioEditionRef.current;
      const docId = documentIdRef.current;
      if (currentEdition?.id && docId) {
        const timeInPart = currentTimeRef.current;
        const globalSeconds = toGlobalSeconds(currentPartIndexRef.current, timeInPart);
        writeAudioEditionPositionSync({
          editionId: currentEdition.id,
          documentId: docId,
          partIndex: currentPartIndexRef.current,
          timeInPart,
          globalTimeSec: globalSeconds,
          totalDurationSec: totalDurationSecondsRef.current ?? currentEdition.totalDurationSec ?? 0,
          updatedAt: Date.now(),
        });
      }
    };

    window.addEventListener("pagehide", handleBeforeUnload);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("pagehide", handleBeforeUnload);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (audioRef.current) {
        void persistPosition(currentTimeRef.current);
      }
      handleBeforeUnload();
    };
  }, [controllerBacked, persistPosition, toGlobalSeconds]);

  // Auto-save every 5s while playing (legacy path only; controller owns 5s scheduler)
  useEffect(() => {
    if (controllerBacked || !isPlaying) return;

    const id = window.setInterval(() => {
      if (audioRef.current) {
        void persistPosition(audioRef.current.currentTime);
      }
    }, 5000);

    return () => window.clearInterval(id);
  }, [controllerBacked, isPlaying, persistPosition]);

  useEffect(() => {
    if (controllerBacked || !fallbackSrc || !pendingAutoplayAfterFallbackRef.current || !audioRef.current) {
      return;
    }

    pendingAutoplayAfterFallbackRef.current = false;
    const audio = audioRef.current;
    audio.load();
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === "function") {
      void playPromise
        .then(() => {
          showSuccess(t("viewer.audioLoaded"), t("viewer.retryPlay"));
        })
        .catch((err) => {
          console.error("[AudiobookViewer] Fallback play error:", err);
          showError(
            t("viewer.playbackFailed"),
            err instanceof Error ? err.message : t("viewer.audioFormatNotSupported")
          );
        });
    }
  }, [controllerBacked, fallbackSrc, showError, showSuccess, t]);

  useEffect(() => {
    return () => {
      if (fallbackSrc?.startsWith("blob:")) {
        URL.revokeObjectURL(fallbackSrc);
      }
    };
  }, [fallbackSrc]);

  useEffect(() => {
    if (controllerBacked) return;
    return () => {
      const docId = documentIdRef.current;
      const globalRounded = Math.floor(
        Number.isFinite(currentGlobalTimeRef.current) && currentGlobalTimeRef.current > 0
          ? currentGlobalTimeRef.current
          : currentTimeRef.current
      );
      if (docId && Number.isFinite(globalRounded) && globalRounded > 0) {
        void updateDocumentProgressAuto(docId, globalRounded);
        void saveDocumentPosition(docId, timePosition(globalRounded, totalDurationSecondsRef.current));
      }
    };
  }, [controllerBacked]); // Refs carry the latest values
  
  const skip = (seconds: number) => {
    if (controllerBacked && viewerSourceKey && sameAudioSourceKey(useAudioPlaybackStore.getState().snapshot?.sourceKey, viewerSourceKey)) {
      void runAudioAction((owner) => owner.seekRelative(seconds));
      return;
    }
    seek(currentTime + seconds);
  };
  
  const goToChapter = (chapter: AudiobookChapter) => {
    seek(chapter.startTime);
    setShowChapters(false);
    setShowChaptersSheet(false);
  };
  
  // Volume controls
  const handleVolumeChange = (newVolume: number) => {
    setVolume(newVolume);
    setIsMuted(newVolume === 0);
    if (newVolume > 0) preMuteVolumeRef.current = newVolume;
    if (controllerBacked) {
      if (isOwnerSource) {
        void runAudioAction((owner) => owner.setVolume(newVolume));
      }
    } else if (audioRef.current) {
      audioRef.current.volume = newVolume;
      audioRef.current.muted = newVolume === 0;
    }
    localStorage.setItem("audiobook-volume", newVolume.toString());
  };
  
  const toggleMute = () => {
    if (controllerBacked) {
      const newMuted = !isMuted;
      setIsMuted(newMuted);
      const targetVol = newMuted ? 0 : (preMuteVolumeRef.current > 0 ? preMuteVolumeRef.current : 0.5);
      if (!newMuted) setVolume(targetVol);
      if (isOwnerSource) {
        void runAudioAction((owner) => owner.setVolume(targetVol));
      }
      return;
    }
    if (audioRef.current) {
      const newMuted = !isMuted;
      audioRef.current.muted = newMuted;
      setIsMuted(newMuted);
      if (!newMuted && volume === 0) {
        setVolume(0.5);
        audioRef.current.volume = 0.5;
      }
    }
  };
  
  // Playback rate (0.5x intervals up to 3x, per the mobile spec).
  const playbackRates = [0.5, 1, 1.5, 2, 2.5, 3];
  const applyPlaybackRate = (nextRate: number) => {
    setPlaybackRate(nextRate);
    if (controllerBacked) {
      if (isOwnerSource) {
        void runAudioAction((owner) => owner.setRate(nextRate));
      }
    } else if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
    localStorage.setItem("audiobook-rate", nextRate.toString());
  };
  const cyclePlaybackRate = () => {
    const currentIndex = playbackRates.indexOf(playbackRate);
    const nextRate = playbackRates[(currentIndex + 1) % playbackRates.length];
    applyPlaybackRate(nextRate);
  };

  // Smart audio nodes initialization (Volume Boost & Silence Skip)
  const audioContextRef = useRef<AudioContext | null>(null);
  useEffect(() => {
    audioContextRef.current = audioContext;
  }, [audioContext]);

  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      if (audio) {
        try {
          audio.pause();
          audio.removeAttribute("src");
          audio.load();
        } catch (_) {}
      }
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        void audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      flushListeningTime();
    };
  }, [flushListeningTime]);

  const initAudioNodes = () => {
    if (!audioRef.current || audioContext) return;
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const srcNode = ctx.createMediaElementSource(audioRef.current);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      const gain = ctx.createGain();
      
      srcNode.connect(analyser);
      analyser.connect(gain);
      gain.connect(ctx.destination);
      
      setAudioContext(ctx);
      setAnalyserNode(analyser);
      setGainNode(gain);
      
      // Sync initial volume boost setting
      gain.gain.value = volumeBoostEnabled ? 2.2 : 1.0;
    } catch (err) {
      console.warn("Failed to initialize AudioContext:", err);
    }
  };

  useEffect(() => {
    if (gainNode) {
      gainNode.gain.value = volumeBoostEnabled ? 2.2 : 1.0;
    }
  }, [volumeBoostEnabled, gainNode]);

  // Smart Silence Skipping interval analyzer
  useEffect(() => {
    if (!silenceSkipEnabled || !analyserNode || !audioRef.current || !isPlaying) return;
    
    const bufferLength = analyserNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    let lastNonSilentTime = Date.now();
    
    const interval = setInterval(() => {
      if (!audioRef.current) return;
      analyserNode.getByteFrequencyData(dataArray);
      
      let sum = 0;
      for (let i = 0; i < bufferLength; i++) {
        sum += dataArray[i];
      }
      const average = sum / bufferLength;
      
      if (average > 8) {
        lastNonSilentTime = Date.now();
      } else {
        const silentDuration = Date.now() - lastNonSilentTime;
        if (silentDuration > 500) {
          // Skip past silence (jump forward 0.5s)
          audioRef.current.currentTime = Math.min(
            audioRef.current.duration || 0,
            audioRef.current.currentTime + 0.5
          );
          lastNonSilentTime = Date.now();
        }
      }
    }, 100);
    
    return () => clearInterval(interval);
  }, [silenceSkipEnabled, analyserNode, isPlaying]);

  // -----------------------------------------------------------------------
  // Single authoritative media-command path (openspec add-audio-editions-
  // and-hands-free-study-mode, task 9.1): the legacy direct
  // navigator.mediaSession handlers are GONE. The platform bridge below
  // (web / desktop Rust / Android Media3) normalizes every command into
  // dispatchRemoteMediaCommand — Normal Mode keeps transport, Study Mode
  // applies the configured per-command mappings.
  // -----------------------------------------------------------------------

  const goNextSectionOrChapter = useCallback(() => {
    if (multiPartInfo && currentPartIndex < multiPartInfo.partFiles.length - 1) {
      goToPart(currentPartIndex + 1);
      return true;
    }
    const next = chapters.find((c) => c.startTime > currentTime + 1);
    if (next) {
      seek(next.startTime);
      return true;
    }
    return false;
  }, [multiPartInfo, currentPartIndex, chapters, currentTime, goToPart, seek]);

  const goPrevSectionOrChapter = useCallback(() => {
    if (multiPartInfo && currentPartIndex > 0) {
      goToPart(currentPartIndex - 1);
      return true;
    }
    const prev = [...chapters].reverse().find((c) => c.startTime < currentTime - 3);
    if (prev) {
      seek(prev.startTime);
      return true;
    }
    return false;
  }, [multiPartInfo, currentPartIndex, chapters, currentTime, goToPart, seek]);

  // The single RemoteMediaContext every adapter dispatches into. Updated via
  // ref so stale closures can never capture an old timestamp/anchor set.
  const remoteMediaContextRef = useRef<RemoteMediaContext>({
    documentId: document.id,
    documentTitle: document.title,
    audioElement: null,
    currentTimestampSec: 0,
    anchors: [],
  });
  const playbackSourceId = isPodcast
    ? String(episodeId ?? document.id)
    : String(audioEdition?.id ?? document.id);
  const playbackSourceKind = isPodcast
    ? ("podcast" as const)
    : audioEdition
      ? ("audio_edition" as const)
      : ("audiobook" as const);
  const playbackSessionId = createLongFormSessionId(playbackSourceKind, playbackSourceId);
  remoteMediaContextRef.current = {
    documentId: document.id,
    documentTitle: document.title,
    editionId: audioEdition?.id,
    sessionId: listeningSession?.id,
    playbackSessionId,
    sourceId: playbackSourceId,
    audioElement: audioRef.current,
    // Anchors are section-local: the capture timestamp is the time within the
    // CURRENT part, not the global timeline.
    currentTimestampSec: controllerBacked && isOwnerSource ? ownerTimeInPart : currentTime,
    anchors: sectionAnchors,
    sectionId: editionSectionIdsRef.current[currentPartIndex],
    // Generated editions anchor precisely; anything without anchors falls to
    // the typed pending-bookmark outcome inside the resolver.
    captureConfidence: sectionAnchors.length > 0 ? "high" : "low",
    provider: audioEdition?.provider,
    onPlayPause: () => {
      void togglePlay();
    },
    onNextChapter: () => {
      if (!goNextSectionOrChapter()) skip(30);
    },
    onPrevChapter: () => {
      if (!goPrevSectionOrChapter()) skip(-15);
    },
    onSeekRelative: (deltaSec: number) => skip(deltaSec),
    onSeekAbsolute: (positionSec: number) => {
      const target = fromGlobalSeconds(positionSec);
      if (multiPartInfo && target.partIndex !== currentPartIndex) {
        setCurrentPartIndex(target.partIndex);
        pendingSeekTimeRef.current = target.timeInPart;
        setIsWaitingForSeek(true);
      } else {
        seek(target.timeInPart);
      }
    },
  };

  // Exactly one media-command adapter per platform (web / desktop / Android).
  useRemoteMediaBridge({
    getContext: () => remoteMediaContextRef.current,
    title: metadata.title || episodeTitle || document.title,
    artist: metadata.author || podcastTitle || document.metadata?.author || "Plethora",
    album: podcastTitle || "Audiobook",
    artworkUrl: localCoverUrl,
    sourceId: playbackSourceId,
    sessionId: playbackSessionId,
    sourceKind: playbackSourceKind,
    section: {
      id: editionSectionIdsRef.current[currentPartIndex],
      index: currentPartIndex,
      title: chapters.find((chapter) => chapter.startTime <= currentTime)?.title,
    },
    isPlaying,
    duration: getTotalDurationSeconds() ?? duration,
    currentTime: Math.floor(currentGlobalTimeRef.current || currentTime),
    playbackRate: playbackRate,
    // Only mount the OS media session for a real legacy playback session:
    // when controllerBacked / GLOBAL_AUDIO_PLAYBACK_ENABLED is active, the
    // single GlobalAudioDesktopBridge owns OS media registration.
    enabled: !controllerBacked && !GLOBAL_AUDIO_PLAYBACK_ENABLED && (isPlaying || currentTime > 0),
    capabilities: {
      canPlay: true,
      canPause: true,
      canResume: true,
      canSeekRelative: true,
      canSeekAbsolute: true,
      precisePosition: true,
      canNext: true,
      canPrevious: true,
    },
  });
  
  // Bookmarks
  const addBookmark = () => {
    const chapter = getCurrentChapter();
    setNewBookmarkTime(currentTime);
    setBookmarkTitleInput(chapter?.title || `Bookmark @ ${audiobookApi.formatDuration(currentTime)}`);
    setBookmarkNoteInput("");
    setShowBookmarkNoteModal(true);
  };

  const saveBookmarkWithNote = () => {
    if (newBookmarkTime === null) return;
    
    const newBookmark: AudiobookBookmark = {
      id: `bookmark-${Date.now()}`,
      time: newBookmarkTime,
      title: bookmarkTitleInput || `Bookmark @ ${audiobookApi.formatDuration(newBookmarkTime)}`,
      note: bookmarkNoteInput.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    
    const updated = [...bookmarks, newBookmark];
    setBookmarks(updated);
    localStorage.setItem(`audiobook-${document.id}-bookmarks`, JSON.stringify(updated));
    setShowBookmarkNoteModal(false);
    showSuccess("Bookmark added", `Saved at ${audiobookApi.formatDuration(newBookmarkTime)}`);
  };
  
  const deleteBookmark = (id: string) => {
    const updated = bookmarks.filter(b => b.id !== id);
    setBookmarks(updated);
    localStorage.setItem(`audiobook-${document.id}-bookmarks`, JSON.stringify(updated));
  };
  
  const goToBookmark = (bookmark: AudiobookBookmark) => {
    seek(bookmark.time);
    setShowBookmarks(false);
  };
  
  // Sleep timer
  const startSleepTimer = (minutes: number) => {
    const endTime = Date.now() + minutes * 60 * 1000;
    if (controllerBacked) {
      void runAudioAction((owner) => owner.setSleepTimer(endTime));
    }
    setSleepTimer({ minutes, endTime, mode: "time" });
    setShowSleepTimer(false);
    showSuccess("Sleep timer set", `Playback will pause in ${minutes} minutes`);
  };

  const startChapterSleepTimer = () => {
    if (controllerBacked) {
      const activeChapter = getCurrentChapter();
      const nextChapter = activeChapter
        ? chapters.find((c) => c.startTime > activeChapter.startTime)
        : undefined;
      const chapEnd = activeChapter?.endTime
        || nextChapter?.startTime
        || (activeChapter ? activeChapter.startTime + (activeChapter.duration || 0) : 0)
        || duration;
      if (chapEnd > currentTime) {
        const deadline = Date.now() + ((chapEnd - currentTime) / Math.max(0.5, playbackRate)) * 1000;
        void runAudioAction((owner) => owner.setSleepTimer(deadline));
        setSleepTimer({ mode: "chapter", endTime: deadline });
      } else {
        setSleepTimer({ mode: "chapter" });
      }
    } else {
      setSleepTimer({ mode: "chapter" });
    }
    setShowSleepTimer(false);
    showSuccess("Sleep timer set", "Playback will pause at the end of the current chapter");
  };
  
  const cancelSleepTimer = () => {
    if (controllerBacked) {
      void runAudioAction((owner) => owner.setSleepTimer(null));
    }
    setSleepTimer(null);
  };

  const handleToggleSilenceSkip = () => {
    if (controllerBacked) {
      void runAudioAction(async (owner) => {
        const next = !silenceSkipEnabled;
        if (await owner.setSilenceSkip?.(next)) setSilenceSkipEnabled(next);
      });
      return;
    }
    initAudioNodes();
    setSilenceSkipEnabled(!silenceSkipEnabled);
  };

  const handleToggleVolumeBoost = () => {
    if (controllerBacked) {
      void runAudioAction(async (owner) => {
        const next = !volumeBoostEnabled;
        if (await owner.setVolumeBoost?.(next)) setVolumeBoostEnabled(next);
      });
      return;
    }
    initAudioNodes();
    setVolumeBoostEnabled(!volumeBoostEnabled);
  };

  // ---- Contextual command-palette actions --------------------------------
  // This viewer is reused as the Podcast tab's inline player (isPodcast). In
  // that case it reports view "podcast" so playback actions route here while
  // PodcastManager handles podcast-specific (episode) actions. Only the active
  // tab's viewer listens.
  const isActiveTab = useIsActiveTab();
  usePaletteActionListener(
    isPodcast ? "podcast" : "audiobook",
    {
      "audiobook.playPause": () => togglePlay(),
      "audiobook.skipBack": () => skip(-10),
      "audiobook.skipForward": () => skip(10),
      "audiobook.cycleSpeed": () => cyclePlaybackRate(),
      "audiobook.toggleMute": () => toggleMute(),
      "audiobook.toggleChapters": () => setShowChapters((prev) => !prev),
      "audiobook.addBookmark": () => addBookmark(),
      "audiobook.toggleTranscript": () => setShowTranscript((prev) => !prev),
      "audiobook.toggleSleepTimer": () => setShowSleepTimer((prev) => !prev),
      "audiobook.toggleFullscreen": () => setIsFullscreen((prev) => !prev),
      // Playback actions reused when serving as the Podcast inline player:
      "podcast.playPause": () => togglePlay(),
      "podcast.skipBack": () => skip(-10),
      "podcast.skipForward": () => skip(10),
      "podcast.toggleTranscript": () => setShowTranscript((prev) => !prev),
    },
    { isActive: isActiveTab },
  );
  
  useEffect(() => {
    if (controllerBacked || !sleepTimer) return;
    
    const interval = setInterval(() => {
      if (!audioRef.current) return;
      
      if (sleepTimer.mode === "time" && sleepTimer.endTime) {
        const timeLeftMs = sleepTimer.endTime - Date.now();
        if (timeLeftMs <= 0) {
          if (isPlaying) {
            audioRef.current.pause();
            setIsPlaying(false);
            audioRef.current.volume = volume;
          }
          setSleepTimer(null);
          showInfo("Sleep timer", "Playback paused");
        } else if (timeLeftMs <= 5000) {
          // Gradual volume fade-out over last 5 seconds
          const factor = timeLeftMs / 5000;
          audioRef.current.volume = volume * factor;
        }
      } else if (sleepTimer.mode === "chapter") {
        const activeChapter = getCurrentChapter();
        if (activeChapter) {
          const chapEnd = activeChapter.endTime || (activeChapter.startTime + (activeChapter.duration || 0));
          if (chapEnd > 0) {
            const timeUntilEnd = chapEnd - audioRef.current.currentTime;
            if (timeUntilEnd <= 0) {
              if (isPlaying) {
                audioRef.current.pause();
                setIsPlaying(false);
                audioRef.current.volume = volume;
              }
              setSleepTimer(null);
              showInfo("Sleep timer", "Chapter finished, playback paused");
            } else if (timeUntilEnd <= 5) {
              // Gradual volume fade-out over last 5 seconds
              const factor = timeUntilEnd / 5;
              audioRef.current.volume = volume * factor;
            }
          }
        }
      }
    }, 250);
    
    return () => {
      clearInterval(interval);
      if (audioRef.current) {
        audioRef.current.volume = volume;
      }
    };
  }, [sleepTimer, isPlaying, volume, showInfo]);
  
  const getCurrentChapter = (): AudiobookChapter | null => {
    if (!chapters.length) return null;

    if (multiPartInfo && chapters.length === multiPartInfo.partFiles.length) {
      const idx = Math.min(currentPartIndex, chapters.length - 1);
      return chapters[idx];
    }

    for (let i = chapters.length - 1; i >= 0; i--) {
      if (currentTime >= chapters[i].startTime) {
        return chapters[i];
      }
    }
    return chapters[0];
  };

  const refreshLocalQueueStatus = useCallback(async () => {
    if (!isTauri() || isPodcast) return;
    try {
      const entry = await getTranscriptionStatus(document.id);
      setLocalQueueEntry(entry);
      if (entry) {
        const targetChapterId = entry.chapterId || document.id;
        // On restart the Zustand store is empty even though the queue and its
        // checkpointed segments are durable. Load the queue's exact transcript
        // row before rendering progress/Continue so the saved prefix is visible.
        if (entry.status === "completed" || activeTranscriptChapterId !== targetChapterId) {
          await loadTranscript(document.id, targetChapterId);
        }
      }
    } catch {
      // Queue status is supplemental UI state; transcript loading still works
      // when an older build has no matching queue entry.
    }
  }, [activeTranscriptChapterId, document.id, isPodcast, loadTranscript]);

  useEffect(() => {
    if (!isTauri() || isPodcast) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void refreshLocalQueueStatus();
    void listen<void>("transcription://queue-updated", () => {
      if (!cancelled) void refreshLocalQueueStatus();
    }).then((dispose) => {
      if (cancelled) dispose();
      else unlisten = dispose;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [isPodcast, refreshLocalQueueStatus]);
  
  const performTranscription = async () => {
    let currentProfiles = profiles;
    if (currentProfiles.length === 0) {
      await fetchProfiles();
      currentProfiles = useTranscriptionStore.getState().profiles;
    }
    const currentAudioSettings = useSettingsStore.getState().settings.audioTranscription;
    const resolution = await resolveTranscriptionWithReadiness(
      currentAudioSettings,
      currentProfiles,
      isNativeMobile() ? "native-mobile" : "desktop",
    );
    if (episodeId && (!podcastMounted.current || podcastIdentity.current !== episodeId)) return;
    if (resolution.ok === false) {
      showTranscriptionResolutionFailure(
        resolution,
        { error: showError, info: showInfo, success: showSuccess },
        handleTranscribe,
      );
      return;
    }
    setActiveTranscriptionResolution(resolution);
    const engine = describeResolution(resolution);

    // Podcasts use their own transcription pipeline (keyed by episodeId), and
    // the audio is fetched by the backend — so document.filePath is often empty.
    if (isPodcast) {
      if (!episodeId) return;
      const allSettings = useSettingsStore.getState().settings;
      const language = currentAudioSettings.language || "en";
      try {
        setPodcastLookupState("active");
        setPodcastLookupError(null);
        setPodcastTranscriptionProgress({ status: "starting", progress: 0 });
        // On mobile the local Whisper/sherpa-onnx sidecar + FFmpeg pipeline
        // doesn't work — route to Groq cloud transcription (which also yields
        // word-level timestamps for karaoke highlighting). Falls back to the
        // local command on desktop (when the provider isn't groq).
        if (resolution.provider === "openrouter") {
          const audioUrl = remoteAudioUrl || document.filePath;
          if (!audioUrl) {
            throw new Error("No audio URL available for this episode.");
          }
          await transcribePodcastEpisodeWithOpenRouter(episodeId, audioUrl, resolution.modelId, language);
        } else if (resolution.provider === "groq") {
          const audioUrl = remoteAudioUrl || document.filePath;
          if (!audioUrl) {
            throw new Error("No audio URL available for this episode.");
          }
          await transcribePodcastEpisodeWithGroq(episodeId, audioUrl, language);
        } else if (resolution.provider === "android-ondevice") {
          // On-device engine: downloads the episode via the existing episode
          // path when it is not local yet, then runs fully offline.
          const audioUrl = remoteAudioUrl || document.filePath;
          if (!audioUrl) {
            throw new Error("No audio URL available for this episode.");
          }
          await transcribePodcastEpisodeOnDevice(episodeId, audioUrl, language);
        } else {
          const autoSegment = allSettings.documents.autoProcessOnImport;
          await transcribePodcastEpisode(episodeId, resolution.modelId, language, autoSegment);
        }
        if (podcastMounted.current && podcastIdentity.current === episodeId) {
          showSuccess("Transcription Started", `Transcribing with ${engine}.`);
        }
      } catch (err) {
        if (podcastIdentity.current === episodeId) {
          setPodcastTranscriptionProgress(null);
          setPodcastLookupState("error");
          setPodcastLookupError(String(err));
          showError("Transcription Failed", String(err));
        }
      }
      return;
    }

    if (!document.filePath) {
      showError("Transcription Error", "No file path available for this document");
      return;
    }

    try {
      const language = currentAudioSettings.language === "auto" ? undefined : (currentAudioSettings.language || "en");

      // Route transcription based on model & provider.
      if (resolution.provider === "openrouter") {
        if (!document.filePath) {
          showError("Transcription Error", "No file path available for this document");
          return;
        }
        setAudiobookTranscriptionProgress({ status: "starting", progress: 0 });
        showInfo("Transcription Started", `Transcribing with ${engine}. You can keep listening while it runs.`);
        try {
          await audiobookApi.transcribeAudiobookWithOpenRouter(document.id, document.filePath, resolution.modelId, language);
          await loadTranscript(document.id, document.id);
          setAudiobookTranscriptionProgress(null);
          showSuccess("Transcription Complete", "Audiobook transcript is ready.");
        } catch (err) {
          setAudiobookTranscriptionProgress(null);
          showError("Transcription Failed", String(err));
        }
      } else if (resolution.provider === "groq") {
        if (!document.filePath) {
          showError("Transcription Error", "No file path available for this document");
          return;
        }
        setAudiobookTranscriptionProgress({ status: "starting", progress: 0 });
        showInfo("Transcription Started", `Transcribing with ${engine}. You can keep listening while it runs.`);
        try {
          await audiobookApi.transcribeAudiobookWithGroq(document.id, document.filePath, language);
          // The command persists segments to the transcript tables; reload them
          // so the panel + karaoke highlight + auto-scroll (book sync) pick up.
          await loadTranscript(document.id, document.id);
          setAudiobookTranscriptionProgress(null);
          showSuccess("Transcription Complete", "Audiobook transcript is ready.");
        } catch (err) {
          setAudiobookTranscriptionProgress(null);
          showError("Transcription Failed", String(err));
        }
      } else if (resolution.provider === "android-ondevice") {
        // On-device engine (Android): same events and transcript tables as
        // Groq, fully offline. The Rust command checkpoints per poll, so a
        // failed/interrupted run resumes on retry.
        setAudiobookTranscriptionProgress({ status: "starting", progress: 0 });
        showInfo("Transcription Started", `Transcribing with ${engine}. You can keep listening while it runs.`);
        try {
          await audiobookApi.transcribeAudiobookOnDevice(document.id, document.filePath, language);
          await loadTranscript(document.id, document.id);
          setAudiobookTranscriptionProgress(null);
          showSuccess("Transcription Complete", "Audiobook transcript is ready.");
        } catch (err) {
          setAudiobookTranscriptionProgress(null);
          showError("Transcription Failed", String(err));
        }
      } else {
        const currentChapter = getCurrentChapter();
        // A partial legacy transcript may live under the chapter selected when
        // the old in-memory job began. Continue that exact row; new jobs keep
        // the viewer's current chapter identity in the durable queue.
        const chapterId = activeTranscriptStatus !== "completed" && activeTranscriptChapterId
          ? activeTranscriptChapterId
          : currentChapter?.id?.toString() || "default";
        await enqueueAutoTranscription(
          document.id,
          document.filePath,
          resolution.provider,
          resolution.modelId,
          currentAudioSettings.language || "en",
          undefined,
          chapterId,
        );
        await refreshLocalQueueStatus();
        showSuccess("Transcription Started", `Transcribing in the background with ${engine}.`);
      }
    } catch (err) {
      showError("Transcription Failed", String(err));
    }
  };

  const handleTranscribe = async () => {
    if (!episodeId) return performTranscription();
    try {
      await startPodcastTranscriptionOnce(episodeId, performTranscription, () => podcastMounted.current && podcastIdentity.current === episodeId, podcastLookupState === "error");
      await refreshPodcastTranscript();
    } catch (error) {
      if (podcastIdentity.current !== episodeId) return;
      setPodcastLookupState("error");
      setPodcastLookupError(error instanceof Error ? error.message : String(error));
    }
  };

  const isCurrentTranscribing = isPodcast
    ? !!podcastTranscriptionProgress
    : (activeJob?.bookId === document.id
      || !!audiobookTranscriptionProgress
      || localQueueEntry?.status === "pending"
      || localQueueEntry?.status === "processing");

  const isTranscribing = isCurrentTranscribing || podcastTranscriptStatus === "transcribing" || podcastTranscriptStatus === "downloading";
  const displayedTranscriptionResolution = activeTranscriptionResolution
    ?? (configuredTranscriptionResolution.ok ? configuredTranscriptionResolution : null);
  const displayedEngine = displayedTranscriptionResolution
    ? describeResolution(displayedTranscriptionResolution)
    : describeResolution(configuredTranscriptionResolution);
  const localQueueIsActive = localQueueEntry?.status === "pending" || localQueueEntry?.status === "processing";
  const hasPartialAudiobookTranscript = !isPodcast
    && !transcript?.segments?.length
    && documentTranscriptSegments.length > 0
    && activeTranscriptStatus !== "completed";

  // Text selection for extracts
  const handleTextSelection = () => {
    const selection = window.getSelection();
    if (selection && selection.toString().trim()) {
      setSelectedText(selection.toString());
    }
  };
  
  const createExtractFromSelection = () => {
    if (selectedText) {
      setIsExtractDialogOpen(true);
    }
  };
  
  // Current chapter
  const currentChapter = getCurrentChapter();

  // Podcast transcripts are stored as a single text blob; split into
  // sentence-based segments so they render like audiobook segments. Podcast
  // Build the display segments for the podcast transcript panel. Real segments
  // from getPodcastTranscript carry start/end in SECONDS (normalized in the API)
  // and may carry per-word timings (Groq word-level) for karaoke highlighting.
  // When no real segments exist, fall back to sentence-splitting the blob with
  // unsynced start/end (timestamps hidden). startTime/endTime are in seconds to
  // match the active-segment lookup in handleTimeUpdate.
  const podcastDisplaySegments = isPodcast
    ? (podcastTranscriptSegments.length > 0
        ? podcastTranscriptSegments
        : (podcastTranscriptText || "")
            .split(/(?<=[.!?])\s+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .map((text, i) => ({ start: 0, end: 0, text, wordTimings: undefined as never })))
        .map((seg, i) => {
          const start = Number.isFinite(seg.start) ? seg.start : 0;
          const end = Number.isFinite(seg.end) ? seg.end : 0;
          return {
            id: `pod-seg-${i}`,
            text: seg.text,
            start,
            end,
            startTime: start,
            endTime: end,
            wordTimings: seg.wordTimings,
          };
        })
    : [];
  const hasPodcastTranscript = isPodcast && (podcastDisplaySegments.length > 0);
  const languageTranscriptSegments = useMemo(() => {
    const sourceSegments = hasPodcastTranscript ? podcastDisplaySegments : (transcript?.segments || documentTranscriptSegments);
    return sourceSegments.flatMap((segment, index) => {
      const candidate = segment as typeof segment & { id?: string; start?: number; end?: number; startTime?: number; endTime?: number; start_ms?: number; end_ms?: number };
      const start = candidate.startTime ?? candidate.start ?? (candidate.start_ms !== undefined ? candidate.start_ms / 1000 : 0);
      const end = candidate.endTime ?? candidate.end ?? (candidate.end_ms !== undefined ? candidate.end_ms / 1000 : 0);
      return Number.isFinite(start) && Number.isFinite(end) && end > start
        ? [{ id: candidate.id ?? `language-audio-${index}`, start, end, text: candidate.text }]
        : [];
    });
  }, [documentTranscriptSegments, hasPodcastTranscript, podcastDisplaySegments, transcript?.segments]);

  // Load podcast transcript when the panel is opened (podcasts are stored in
  // podcast_episodes.transcript_text, a separate system from the document
  // transcript tables that loadTranscript() reads from).
  useEffect(() => {
    setPodcastLookupState("loading");
    setPodcastLookupError(null);
    setPodcastTranscriptText(null);
    setPodcastTranscriptSegments([]);
    setPodcastTranscriptStatus(null);
    setPodcastTranscriptionProgress(null);
    podcastAutoAttempt.current = null;
    if (showTranscript && episodeId) void refreshPodcastTranscript();
    return () => { podcastRequest.current += 1; };
  }, [showTranscript, episodeId, refreshPodcastTranscript, podcastRefresh]);

  // Listen for podcast transcription progress/complete/error events so the
  // panel's progress bar and transcript reflect the background job.
  useEffect(() => {
    if (!isTauri() || !isPodcast || !episodeId) return;
    let unlisteners: Array<() => void> = [];
    let cancelled = false;

    const setupListeners = async () => {
      try {
        const u1 = await listen<{ episodeId: string; status: string; progress: number }>(
          "podcast://transcription-progress",
          (e) => {
            if (cancelled || e.payload.episodeId !== episodeId || podcastIdentity.current !== episodeId) return;
            podcastRequest.current += 1;
            setPodcastLookupState("active");
            setPodcastTranscriptionProgress({ status: e.payload.status, progress: e.payload.progress });
            setPodcastTranscriptStatus(e.payload.status);
          },
        );
        const u2 = await listen<{ episodeId: string; segmentCount: number; duration: number }>(
          "podcast://transcription-complete",
          async (e) => {
            if (cancelled || e.payload.episodeId !== episodeId || podcastIdentity.current !== episodeId) return;
            await refreshPodcastTranscript();
          },
        );
        const u3 = await listen<{ episodeId: string; error: string }>(
          "podcast://transcription-error",
          (e) => {
            if (cancelled || e.payload.episodeId !== episodeId || podcastIdentity.current !== episodeId) return;
            podcastRequest.current += 1;
            setPodcastTranscriptionProgress(null);
            setPodcastTranscriptStatus("error");
            setPodcastLookupState("error");
            setPodcastLookupError(e.payload.error);
            showError("Transcription Failed", e.payload.error);
          },
        );

        const u4 = await listen<void>("transcription://queue-updated", () => {
          if (!cancelled && showTranscript && podcastLookupStateRef.current !== "ready") void refreshPodcastTranscript();
        });
        if (cancelled) {
          u1();
          u2();
          u3();
          u4();
        } else {
          unlisteners = [u1, u2, u3, u4];
          if (showTranscript) await refreshPodcastTranscript();
        }
      } catch (err) {
        console.error("Failed to setup podcast transcription listeners:", err);
      }
    };

    setupListeners();

    return () => {
      cancelled = true;
      unlisteners.forEach((u) => u());
    };
  }, [isPodcast, episodeId, showTranscript, refreshPodcastTranscript, showError]);

  // Auto-start transcription for podcasts when the transcript view is opened and none exists
  useEffect(() => {
    if (!showTranscript || !episodeId || podcastLookupState !== "missing" || podcastAutoAttempt.current === episodeId) return;
    podcastAutoAttempt.current = episodeId;
    void handleTranscribe();
  }, [showTranscript, episodeId, podcastLookupState]);

  // Listen for audiobook (non-podcast) Groq transcription progress/complete/error
  // events so the transcript panel's progress bar reflects the background job run
  // by transcribe_audio_file_groq. (Podcasts use the podcast:// events above.)
  useEffect(() => {
    if (isPodcast) return;
    if (!isTauri()) return;
    let unlisteners: Array<() => void> = [];
    let cancelled = false;

    const setupListeners = async () => {
      try {
        const u1 = await listen<{ documentId: string; status: string; progress: number; message?: string }>(
          "audiobook://transcription-progress",
          (e) => {
            if (e.payload.documentId !== document.id) return;
            setAudiobookTranscriptionProgress({
              status: e.payload.status,
              progress: e.payload.progress,
              message: e.payload.message,
            });
          },
        );
        const u2 = await listen<{ documentId: string; segmentCount: number }>(
          "audiobook://transcription-complete",
          async (e) => {
            if (e.payload.documentId !== document.id) return;
            setAudiobookTranscriptionProgress(null);
            // Reload transcript segments from the DB so the panel + karaoke +
            // auto-scroll (book sync) pick them up.
            try {
              await loadTranscript(document.id, document.id);
              showSuccess("Transcription Complete", "Audiobook transcript is ready.");
            } catch { /* non-critical */ }
          },
        );
        if (cancelled) {
          u1();
          u2();
        } else {
          unlisteners = [u1, u2];
        }
      } catch (err) {
        console.error("Failed to setup audiobook transcription listeners:", err);
      }
    };

    setupListeners();

    return () => {
      cancelled = true;
      unlisteners.forEach((u) => u());
    };
  }, [isPodcast, document.id, loadTranscript, showSuccess]);

  useEffect(() => {
    if (!showTranscript) return;
    if (isPodcast) return; // podcasts use the effect above, not the document transcript store
    if (transcript?.segments?.length) return;
    if (documentTranscriptSegments.length > 0) return;

    // Try loading transcript with several possible chapter IDs:
    // 1. document.id (how auto-transcription stores it)
    // 2. chapter-based ID (how in-viewer transcription stores it)
    // 3. "default" (fallback)
    const chapterId = currentChapter?.id?.toString() || "default";
    const tryLoad = async () => {
      for (const cid of [document.id, chapterId, "default"]) {
        try {
          await loadTranscript(document.id, cid);
          const segments = useTranscriptionStore.getState().activeSegments;
          if (segments.length > 0) return;
        } catch (_e) { /* non-critical */ }
      }
    };
    tryLoad();
  }, [
    showTranscript,
    isPodcast,
    transcript?.segments?.length,
    documentTranscriptSegments.length,
    loadTranscript,
    document.id,
    currentChapter?.id,
  ]);

  // Sync transcript to documents.content so the AI assistant can access it
  useEffect(() => {
    if (!isTauri() || documentTranscriptSegments.length === 0 || transcript?.segments?.length) return;
    const fullText = documentTranscriptSegments.map(s => s.text).join(" ");
    if (!fullText) return;
    (async () => {
      try {
        const doc = await getDocument(document.id);
        if (!doc?.content) {
          await updateDocumentContent(document.id, fullText);
        }
      } catch { /* non-critical */ }
    })();
  }, [documentTranscriptSegments, document.id, isTauri, transcript?.segments?.length]);

  useEffect(() => {
    if (controllerBacked || !isActiveTab) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }
      
      switch (e.key) {
        case " ":
          e.preventDefault();
          togglePlay();
          break;
        case "ArrowLeft":
          e.preventDefault();
          skip(e.shiftKey ? -30 : -10);
          break;
        case "ArrowRight":
          e.preventDefault();
          skip(e.shiftKey ? 30 : 10);
          break;
        case "ArrowUp":
          e.preventDefault();
          handleVolumeChange(Math.min(1, volume + 0.1));
          break;
        case "ArrowDown":
          e.preventDefault();
          handleVolumeChange(Math.max(0, volume - 0.1));
          break;
        case "m":
          e.preventDefault();
          toggleMute();
          break;
        case "s":
          e.preventDefault();
          cyclePlaybackRate();
          break;
        case "b":
          e.preventDefault();
          addBookmark();
          break;
        case "t":
          e.preventDefault();
          setShowTranscript(prev => !prev);
          break;
        case "c":
          e.preventDefault();
          // On mobile the desktop left sidebar is unreachable, so toggle the
          // adaptive chapters sheet instead. On desktop, toggle the sidebar.
          if (isMobile) {
            setShowChaptersSheet(prev => !prev);
          } else {
            setShowChapters(prev => !prev);
          }
          break;
        case "f":
          e.preventDefault();
          setIsFullscreen(prev => !prev);
          break;
      }
    };
    
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [controllerBacked, isActiveTab, isPlaying, volume, playbackRate]);
  
  // Progress bar click handler
  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isDownloading) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const percent = (e.clientX - rect.left) / rect.width;
    seek(percent * duration);
  };
  
  return (
    <div className={cn(
      "flex flex-col bg-background h-full relative",
      isFullscreen && "fixed inset-0 z-50"
    )}>
      {languageTranscriptSegments.length > 0 && (
        <LanguageVideoHost
          videoId={document.id}
          documentId={document.id}
          sourceFingerprint={`${document.id}:${languageTranscriptSegments.length}:${duration}`}
          segments={languageTranscriptSegments}
          currentTime={currentTime}
          onSeek={(time) => seek(time)}
        />
      )}
      {/* Mobile top bar: back chevron + title + details. Rendered only on mobile
          (PodcastManager supplies its own external bar on desktop-style mounts). */}
      {isMobile && !hideTitleHeader && (
        <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border bg-card/80 backdrop-blur-md flex-shrink-0 safe-top">
          <button
            onClick={() => onBack?.()}
            className="flex-shrink-0 w-9 h-9 -ml-1 flex items-center justify-center rounded-full hover:bg-muted transition-colors active:scale-95"
            aria-label="Back"
          >
            <CaretLeft className="w-6 h-6" />
          </button>
          <div className="flex-1 min-w-0 text-center">
            <p className="text-sm font-semibold text-foreground truncate">
              {episodeTitle || document.title}
            </p>
            {podcastTitle && (
              <p className="text-xs text-muted-foreground truncate">{podcastTitle}</p>
            )}
          </div>
          <button
            onClick={() => setShowMobileDetails((v) => !v)}
            className={cn(
              "flex-shrink-0 w-9 h-9 -mr-1 flex items-center justify-center rounded-full transition-colors active:scale-95",
              showMobileDetails ? "bg-primary/10 text-primary" : "hover:bg-muted"
            )}
            aria-label="Details"
          >
            <Info className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Mobile details panel (toggled by the info button). */}
      {isMobile && !hideTitleHeader && showMobileDetails && (
        <div className="px-4 py-3 border-b border-border bg-card/60 flex-shrink-0 space-y-1.5 text-sm">
          <p className="font-medium text-foreground">{episodeTitle || document.title}</p>
          {podcastTitle && <p className="text-muted-foreground">{podcastTitle}</p>}
          <p className="text-muted-foreground">
            {audiobookApi.formatDuration(duration)} · {playbackRate}x speed
          </p>
        </div>
      )}

      {/* Premium SponsorBlock Skip Notification Overlay */}
      {skipNotification && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top duration-300">
          <div className="px-4 py-3 bg-card/85 backdrop-blur-md border border-border/60 rounded-2xl shadow-xl flex items-center gap-3.5 max-w-sm sm:max-w-md ring-1 ring-black/5">
            <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm flex-shrink-0 animate-pulse">
              <Sparkle className="h-5.5 w-5.5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground tracking-wide uppercase opacity-90">
                SponsorBlock
              </p>
              <p className="text-sm font-medium text-muted-foreground truncate leading-normal">
                {skipNotification.undoable
                  ? `Auto-skipped: ${getCategoryDisplayName(skipNotification.category as any)} (${skipNotification.savedSeconds}s)`
                  : `Sponsored segment cut from downloaded file (${skipNotification.savedSeconds}s saved!)`
                }
              </p>
            </div>
            {skipNotification.undoable && (
              <button
                onClick={() => handleUndoSkip(skipNotification.originalStart!, skipNotification.originalEnd!, skipNotification.category)}
                className="px-3 py-1.5 bg-primary text-primary-foreground hover:bg-primary/95 text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
              >
                <ArrowCounterClockwise className="h-3.5 w-3.5" />
                Undo
              </button>
            )}
            <button
              onClick={() => setSkipNotification(null)}
              className="p-1.5 hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg transition-colors flex-shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
      {/* Audio element - mounted only on the legacy path; controller-backed
          presentations own zero media elements. */}
      {!controllerBacked && (
        <audio
          ref={audioRef}
          src={playbackSource || undefined}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onDurationChange={handleDurationChange}
          onCanPlay={handleCanPlay}
          onProgress={handleProgress}
          onStalled={handleStalled}
          onEnded={() => {
            reportLegacyPlayback(false, !multiPartInfo || currentPartIndex >= multiPartInfo.partFiles.length - 1);
            handleEnded();
          }}
          onPlay={() => setIsPlaying(true)}
          onPlaying={() => reportLegacyPlayback(true)}
          onWaiting={() => reportLegacyPlayback(false)}
          onSeeking={() => reportLegacyPlayback(false)}
          onPause={() => { reportLegacyPlayback(false); handlePause(); }}
          onError={handleAudioError}
        />
      )}

      {controllerBacked && activeOtherTitle && !isOwnerSource && (
        <div
          role="status"
          className="mx-4 mt-3 mb-1 flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
        >
          <span className="truncate text-muted-foreground">
            {t("audio.playingElsewhere", { title: activeOtherTitle }) !== "audio.playingElsewhere"
              ? t("audio.playingElsewhere", { title: activeOtherTitle })
              : `Playing elsewhere: ${activeOtherTitle}`}
          </span>
          {viewerSourceKey && (
            <button
              type="button"
              className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
              onClick={() => {
                setControllerAttemptedSourceSig(viewerSourceSignature);
                void runAudioAction((owner) =>
                  owner.load(viewerSourceKey, { intent: "play", queue: queueKeys }),
                );
              }}
            >
              {t("viewer.play") !== "viewer.play" ? t("viewer.play") : "Play"}
            </button>
          )}
        </div>
      )}

      <AudiobookPlaybackErrorNotice
        error={playbackError}
        retryLabel={t("viewer.retryPlay")}
        onRetry={retryPlayback}
      />
      
      {/* Main content area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left sidebar - Chapters/Bookmarks (desktop only) */}
        {!isMobile && (showChapters || showBookmarks) && (
          <div className="w-80 border-r border-border bg-card flex flex-col">
            <div className="flex items-center justify-between border-b border-border p-3">
              <h3 className="font-semibold">
                {showChapters ? t("viewer.chapters") : t("viewer.bookmarks")}
              </h3>
              <button
                onClick={() => {
                  setShowChapters(false);
                  setShowBookmarks(false);
                }}
                className="p-1 hover:bg-muted rounded"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            
            {/* Part selector for multi-part books */}
            {showChapters && multiPartInfo && (
              <div className="border-b border-border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground mb-1.5">{t("viewer.selectPart")}</p>
                <select
                  value={currentPartIndex}
                  onChange={(e) => goToPart(Number(e.target.value))}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-foreground cursor-pointer"
                >
                  {multiPartInfo.partFiles.map((part, idx) => {
                    const fileName = part.split(/[/\\]/).pop() || `Part ${idx + 1}`;
                    return (
                      <option key={idx} value={idx}>
                        Part {idx + 1}: {fileName}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
            
            <div className="flex-1 overflow-y-auto">
              {showChapters && chapters.map((chapter) => (
                <button
                  key={chapter.id}
                  onClick={() => goToChapter(chapter)}
                  className={cn(
                    "w-full px-4 py-3 text-left hover:bg-muted transition-colors border-b border-border/50",
                    currentChapter?.id === chapter.id && "bg-primary/10 text-primary"
                  )}
                >
                  <p className="text-sm font-medium">{chapter.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {audiobookApi.formatDuration(chapter.startTime)}
                  </p>
                </button>
              ))}
              
              {showBookmarks && (
                <>
                  {bookmarks.length === 0 ? (
                    <div className="p-4 text-center text-sm text-muted-foreground">
                      {t("viewer.noBookmarksYet")}
                    </div>
                  ) : (
                    bookmarks.map(bookmark => (
                      <div
                        key={bookmark.id}
                        className="flex items-start gap-2 px-4 py-3 border-b border-border/50 hover:bg-muted group"
                      >
                        <button
                          onClick={() => goToBookmark(bookmark)}
                          className="flex-1 text-left"
                        >
                          <p className="text-sm font-medium">{bookmark.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {audiobookApi.formatDuration(bookmark.time)}
                          </p>
                          {bookmark.note && (
                            <p className="text-xs text-muted-foreground mt-1">
                              {bookmark.note}
                            </p>
                          )}
                        </button>
                        <button
                          onClick={() => deleteBookmark(bookmark.id)}
                          className="opacity-0 group-hover:opacity-100 p-1 hover:bg-destructive/10 hover:text-destructive rounded"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))
                  )}
                </>
              )}
            </div>
          </div>
        )}
        
        {/* Center - Main player */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Cover and info */}
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="flex flex-col items-center max-w-md w-full">
              {/* Cover */}
              <div
                className="relative mb-6 aspect-square w-full max-w-[300px] rounded-xl overflow-hidden shadow-2xl cursor-pointer group"
                onClick={togglePlay}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePlay(); } }}
                aria-label={isPlaying ? t("viewer.pause") : t("viewer.play")}
              >
                {localCoverUrl ? (
                  <img
                    src={localCoverUrl}
                    alt={document.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-muted flex items-center justify-center">
                    <Headphones className="h-24 w-24 text-muted-foreground" />
                  </div>
                )}

                {/* Play/pause overlay on hover */}
                <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/40 transition-all duration-200">
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    {isPlaying ? (
                      <Pause className="h-16 w-16 text-white drop-shadow-lg" />
                    ) : (
                      <Play className="h-16 w-16 text-white drop-shadow-lg" />
                    )}
                  </div>
                </div>

                {/* Playing indicator */}
                {isPlaying && (
                  <div className="absolute bottom-4 right-4 flex gap-1">
                    {[1, 2, 3].map(i => (
                      <div
                        key={i}
                        className="w-1 h-4 bg-primary rounded-full animate-pulse"
                        style={{ animationDelay: `${i * 0.1}s` }}
                      />
                    ))}
                  </div>
                )}

                {isDownloading && (
                  <div className="absolute inset-0 bg-background/80 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center z-20 cursor-default" onClick={(e) => e.stopPropagation()}>
                    <CircleNotch className="h-10 w-10 text-primary animate-spin mb-4" />
                    <h3 className="font-semibold text-foreground mb-1 text-sm">
                      {downloadStatus === "cutting" ? "Stripping Sponsor Segments..." : "Downloading Episode..."}
                    </h3>
                    <p className="text-xs text-muted-foreground mb-4 max-w-[220px]">
                      {downloadStatus === "cutting"
                        ? "Using SponsorBlock and ffmpeg to cut sponsored segments"
                        : `Downloaded ${downloadProgress}%`}
                    </p>
                    <div className="w-full bg-muted rounded-full h-1.5 max-w-[180px] overflow-hidden mb-3">
                      <div 
                        className="bg-primary h-full transition-all duration-300 rounded-full"
                        style={{ width: `${downloadProgress}%` }}
                      />
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        shouldPlayAfterDownloadRef.current = !shouldPlayAfterDownloadRef.current;
                        setIsPlaying(shouldPlayAfterDownloadRef.current);
                      }}
                      className="px-3 py-1 bg-primary/25 text-primary hover:bg-primary/35 text-xs font-semibold rounded-lg transition-all"
                    >
                      {isPlaying ? "Cancel Auto-Play" : "Play When Ready"}
                    </button>
                  </div>
                )}

                {!isDownloading && generationJob && generationJob.status === "generating" && (
                  <div className="absolute inset-0 bg-background/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center z-20 cursor-default" onClick={(e) => e.stopPropagation()}>
                    <CircleNotch className="h-10 w-10 text-primary animate-spin mb-4" />
                    <h3 className="font-semibold text-foreground mb-1 text-sm">
                      Synthesizing Audio Edition...
                    </h3>
                    <p className="text-xs text-muted-foreground mb-4 max-w-[220px]">
                      {generationJob.totalSections > 0
                        ? `Synthesized ${generationJob.completedSections} of ${generationJob.totalSections} sections (${generationJob.progressPercent}%)`
                        : "Preparing audio synthesis..."}
                    </p>
                    <div className="w-full bg-muted rounded-full h-1.5 max-w-[180px] overflow-hidden mb-3">
                      <div 
                        className="bg-primary h-full transition-all duration-300 rounded-full"
                        style={{ width: `${generationJob.progressPercent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
              
              {/* Info */}
              {!hideTitleHeader && (
                <>
                  <h1 className="text-xl font-bold text-center mb-1">{episodeTitle || document.title}</h1>
                  <p className="text-muted-foreground text-center mb-2">
                    {podcastTitle || metadata.author || document.metadata?.author}
                  </p>
                </>
              )}
              
              {/* Multi-part indicator */}
              {multiPartInfo && (
                <div className="flex items-center justify-center gap-2 mb-2">
                  <span className="text-xs text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">
                    {t("viewer.partOf", { current: currentPartIndex + 1, total: multiPartInfo.partFiles.length })}
                  </span>
                </div>
              )}
              
              {currentChapter && (
                <p className="text-sm text-primary text-center">
                  {currentChapter.title}
                </p>
              )}
            </div>
          </div>
          
          {/* Controls */}
          <div className={cn(
            "border-t border-border bg-card p-4",
            isMobile && "pb-[calc(5rem+env(safe-area-inset-bottom))]"
          )}>
            {/* Mobile chapter chip — tappable "now playing" chapter that opens
                the chapters sheet. Mirrors the Spotify/Apple Podcasts pattern:
                surfaces the current chapter at a glance and keeps the control
                row uncluttered. Only shown when there is more than one real
                chapter (the parser synthesizes a dummy "Chapter 1" otherwise). */}
            {isMobile && chapters.length > 1 && (
              <button
                type="button"
                onClick={() => setShowChaptersSheet(true)}
                className="mx-auto mb-3 flex max-w-full items-center gap-2 rounded-full bg-muted/60 px-3.5 py-1.5 text-sm text-foreground transition-colors hover:bg-muted active:scale-[0.98]"
                aria-label={t("viewer.chapters")}
              >
                <List className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate font-medium">
                  {currentChapter?.title || t("viewer.chapters")}
                </span>
                <CaretRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </button>
            )}

            {/* Progress bar */}
            <div className="mb-4">
              <div 
                className={cn(
                  "h-2 bg-muted rounded-full relative group",
                  isDownloading ? "cursor-not-allowed opacity-50" : "cursor-pointer"
                )}
                onClick={handleProgressClick}
                onContextMenu={isPodcast ? (e) => {
                  e.preventDefault();
                  setShowAdEditor(true);
                } : undefined}
                title={isPodcast ? "Right-click to manage ad intervals" : undefined}
              >
                {/* Buffered */}
                <div 
                  className="absolute h-full bg-muted-foreground/30 rounded-full"
                  style={{ width: `${duration > 0 ? (buffered / duration) * 100 : 0}%` }}
                />
                {/* Detected Ad Intervals */}
                {duration > 0 && adIntervals.map((ad) => {
                  const left = Math.max(0, (ad.startMs / 1000 / duration) * 100);
                  const width = Math.min(100 - left, ((ad.endMs - ad.startMs) / 1000 / duration) * 100);
                  return (
                    <div
                      key={ad.id}
                      data-testid={`seekbar-ad-segment-${ad.id}`}
                      className="absolute h-full bg-amber-500/70 rounded-none z-10 pointer-events-none"
                      style={{
                        left: `${left}%`,
                        width: `${width}%`,
                        backgroundImage: "repeating-linear-gradient(45deg, transparent, transparent 3px, rgba(0,0,0,0.2) 3px, rgba(0,0,0,0.2) 6px)",
                      }}
                      title={`Ad: ${(ad.category || "sponsor").replace(/_/g, " ")}`}
                    />
                  );
                })}
                {/* Played */}
                <div 
                  className="absolute h-full bg-primary rounded-full"
                  style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
                />
                {/* Handle */}
                <div 
                  className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-primary rounded-full shadow transition-transform scale-75 group-hover:scale-110 duration-200"
                  style={{ left: `calc(${duration > 0 ? (currentTime / duration) * 100 : 0}% - 8px)` }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground mt-1">
                <div className="flex items-center gap-1">
                  <span>{audiobookApi.formatDuration(currentTime)}</span>
                  {isWaitingForSeek && (
                    <span className="text-[10px] bg-primary/20 text-primary px-1 rounded animate-pulse">
                      {t("viewer.loadingPosition") || "Loading position..."}
                    </span>
                  )}
                </div>
                <span>{audiobookApi.formatDuration(duration)}</span>
              </div>

            </div>
            
            {/* Control buttons */}
            <div className="flex items-center justify-between">
              {/* Left - Secondary controls (desktop only; mobile uses the top bar
                  for back/details and keeps the center playback cluster). */}
              {!isMobile && (
              <div className="flex items-center gap-2">
                {/* Chapters */}
                <button
                  onClick={() => {
                    setShowChapters(!showChapters);
                    setShowBookmarks(false);
                  }}
                  className={cn(
                    "p-2 rounded-lg transition-colors",
                    showChapters ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                  )}
                  title={t("viewer.chapters")}
                >
                  <List className="h-5 w-5" />
                </button>
                
                {/* Bookmarks */}
                <button
                  onClick={() => {
                    setShowBookmarks(!showBookmarks);
                    setShowChapters(false);
                  }}
                  className={cn(
                    "p-2 rounded-lg transition-colors",
                    showBookmarks ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                  )}
                  title={t("viewer.bookmarks")}
                >
                  <Bookmark className="h-5 w-5" />
                </button>
                
                {/* Add bookmark */}
                <button
                  onClick={addBookmark}
                  className="p-2 hover:bg-muted rounded-lg transition-colors"
                  title={t("viewer.addBookmark")}
                >
                  <BookmarkSimple className="h-5 w-5" />
                </button>

                {/* Ads (Podcasts) */}
                {isPodcast && (
                  <button
                    type="button"
                    onClick={() => setShowAdEditor(true)}
                    data-testid="open-ad-editor-btn"
                    className="p-2 hover:bg-muted rounded-lg transition-colors text-amber-500 hover:text-amber-600"
                    title="Advertisement intervals"
                  >
                    <Tag className="h-5 w-5" weight="fill" />
                  </button>
                )}
              </div>
              )}

              {/* Center - Main playback */}
              <div className="flex items-center gap-3">
                <button
                  onClick={() => skip(-30)}
                  disabled={isDownloading}
                  className={cn(
                    "p-2 rounded-lg transition-colors",
                    isDownloading ? "text-muted-foreground/40 cursor-not-allowed" : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                  title={t("viewer.skipBack30s")}
                >
                  <SkipBack className="h-5 w-5" />
                </button>
                
                <button
                  onClick={togglePlay}
                  className="p-4 bg-primary text-primary-foreground rounded-full hover:opacity-90 transition-opacity"
                  title={t("viewer.playPause")}
                >
                  {isDownloading ? (
                    <CircleNotch className="h-6 w-6 animate-spin text-primary-foreground" />
                  ) : isPlaying ? (
                    <Pause className="h-6 w-6" />
                  ) : (
                    <Play className="h-6 w-6" />
                  )}
                </button>
                
                <button
                  onClick={() => skip(30)}
                  disabled={isDownloading}
                  className={cn(
                    "p-2 rounded-lg transition-colors",
                    isDownloading ? "text-muted-foreground/40 cursor-not-allowed" : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                  title={t("viewer.skipForward30s")}
                >
                  <SkipForward className="h-5 w-5" />
                </button>
              </div>
              
              {/* Right - Additional controls */}
              <div className="flex items-center gap-3">
                {/* Study Mode quick toggle with persistent indicator (task 9.4):
                    always visible so an active Study Mode is never silent. */}
                <StudyModeToggle />

                {/* Listening Session Inbox (task 8.1): review hands-free
                    captures from the player surface. */}
                <button
                  onClick={() => setShowInbox(true)}
                  className="p-2 rounded-lg transition-colors hover:bg-muted text-muted-foreground hover:text-foreground"
                  title="Review Listening Session"
                  aria-label="Review listening session captures"
                >
                  <Headphones className="h-5 w-5" />
                </button>

                {/* Listen Later queue (task 8.4): continuous playlist. */}
                <button
                  onClick={() => setShowListenLater(true)}
                  className="p-2 rounded-lg transition-colors hover:bg-muted text-muted-foreground hover:text-foreground relative"
                  title="Listen Later queue"
                  aria-label="Open the Listen Later queue"
                >
                  <List className="h-5 w-5" />
                  {listenLaterCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center">
                      {listenLaterCount}
                    </span>
                  )}
                </button>

                {/* Source-provenance flashcard from the recent passage (7.6) */}
                <button
                  onClick={() => void createFlashcardFromPassage()}
                  className="p-2 rounded-lg transition-colors hover:bg-muted text-muted-foreground hover:text-foreground"
                  title="Create flashcard from recent passage"
                  aria-label="Create flashcard from recent passage"
                >
                  <Sparkle className="h-5 w-5" />
                </button>

                {/* Sleep timer indicator */}
                {sleepTimer && (
                  <button
                    onClick={cancelSleepTimer}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs text-amber-500 bg-amber-500/10 rounded-lg hover:bg-amber-500/20"
                    title={t("viewer.cancelSleepTimer")}
                  >
                    <Moon className="h-3 w-3 animate-pulse" />
                    {sleepTimer.mode === "time" && sleepTimer.endTime ? (
                      audiobookApi.formatDuration(Math.max(0, (sleepTimer.endTime - Date.now()) / 1000))
                    ) : (
                      "Chapter"
                    )}
                  </button>
                )}
                
                {/* Sleep timer */}
                <button
                  onClick={() => setShowSleepTimer(!showSleepTimer)}
                  className={cn(
                    "p-2 rounded-lg transition-colors relative",
                    showSleepTimer ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                  )}
                  title={t("viewer.sleepTimer")}
                >
                  <Clock className="h-5 w-5" />
                </button>

                {/* Silence Skipping */}
                <button
                  onClick={handleToggleSilenceSkip}
                  disabled={controllerBacked && ownerCapabilities?.canSkipSilence !== true}
                  className={cn(
                    "p-2 rounded-lg transition-colors relative",
                    silenceSkipEnabled ? "bg-primary text-primary-foreground" : "hover:bg-muted text-muted-foreground"
                  )}
                  title="Silence Skipping"
                >
                  <Sparkle className="h-5 w-5" />
                </button>

                {/* Volume Boost */}
                <button
                  onClick={handleToggleVolumeBoost}
                  disabled={controllerBacked && ownerCapabilities?.canBoostVolume !== true}
                  className={cn(
                    "p-2 rounded-lg transition-colors relative",
                    volumeBoostEnabled ? "bg-primary text-primary-foreground" : "hover:bg-muted text-muted-foreground"
                  )}
                  title="Volume Boost"
                >
                  <SpeakerHigh className="h-5 w-5" />
                </button>
                
                {/* Speed Slider */}
                <div className="flex items-center gap-2 px-2.5 py-1 bg-muted/40 rounded-lg border border-border/50">
                  <span className="text-[10px] text-muted-foreground font-semibold select-none">Speed:</span>
                  <input
                    type="range"
                    min="0.5"
                    max="3.0"
                    step="0.05"
                    value={playbackRate}
                    onChange={(e) => {
                      const rate = parseFloat(e.target.value);
                      applyPlaybackRate(rate);
                    }}
                    className="w-16 h-1 bg-muted rounded-full appearance-none cursor-pointer accent-primary [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-2.5 [&::-webkit-slider-thumb]:h-2.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary"
                  />
                  <span className="text-[11px] font-bold text-foreground w-10 text-right select-none">
                    {playbackRate.toFixed(2)}x
                  </span>
                </div>
                
                {/* Volume (desktop only — mobile uses hardware volume) */}
                {!isMobile && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={toggleMute}
                    className="p-2 hover:bg-muted rounded-lg transition-colors"
                    title={t("viewer.mute")}
                  >
                    {isMuted || volume === 0 ? (
                      <SpeakerSlash className="h-5 w-5" />
                    ) : (
                      <SpeakerHigh className="h-5 w-5" />
                    )}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={isMuted ? 0 : volume}
                    onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                    className="w-20 h-1 bg-muted rounded-full appearance-none cursor-pointer"
                  />
                </div>
                )}

                {/* Chapters — opens the adaptive chapters sheet. Visible on both
                    mobile and desktop so chapter navigation is reachable in every
                    mount context (notably the Queue, where the title header — and
                    thus the desktop-only left-cluster button — is hidden). The
                    existing desktop left-cluster button is preserved for muscle
                    memory; both toggle the same sheet. */}
                {chapters.length > 0 && (
                <button
                  onClick={() => setShowChaptersSheet(true)}
                  className={cn(
                    "p-2 rounded-lg transition-colors",
                    showChaptersSheet ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                  )}
                  title={t("viewer.chapters")}
                  aria-label={t("viewer.chapters")}
                >
                  <List className="h-5 w-5" />
                </button>
                )}

                {/* Transcript toggle */}
                <button
                  onClick={() => setShowTranscript(!showTranscript)}
                  className={cn(
                    "p-2 rounded-lg transition-colors",
                    showTranscript ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                  )}
                  title={t("viewer.transcript")}
                >
                  <TextT className="h-5 w-5" />
                </button>
                
                {/* Fullscreen (desktop only) */}
                {!isMobile && (
                <button
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  className="p-2 hover:bg-muted rounded-lg transition-colors"
                  title={t("viewer.fullscreen")}
                >
                  {isFullscreen ? (
                    <ArrowsInSimple className="h-5 w-5" />
                  ) : (
                    <ArrowsOutSimple className="h-5 w-5" />
                  )}
                </button>
                )}
              </div>
            </div>
          </div>
        </div>
        
        {/* Right sidebar - Transcript */}
        {showTranscript && (
          <div className={cn(
            "bg-card flex flex-col",
            // Desktop: a fixed-width sidebar beside the player. Mobile: a
            // full-screen overlay sheet (the w-96 sidebar is unusable on a phone)
            // so the streaming transcript + karaoke word highlight have room.
            isMobile
              ? "fixed inset-0 z-[60] w-full h-full"
              : "w-96 border-l border-border"
          )}>
            <div className="flex items-center gap-2 border-b border-border p-3 safe-top">
              {isMobile && (
                <button
                  onClick={() => setShowTranscript(false)}
                  className="p-2 -ml-2 hover:bg-muted rounded-lg active:scale-95 transition-transform"
                  aria-label="Go back to player"
                >
                  <CaretLeft className="h-5 w-5" />
                </button>
              )}
              <h3 className="font-semibold flex-1">{t("viewer.transcript")}</h3>
              {!isMobile && (
                <button
                  onClick={() => setShowTranscript(false)}
                  className="p-2 -mr-2 hover:bg-muted rounded-full active:scale-95 transition-transform"
                  aria-label="Close transcript"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>

            <div
              ref={transcriptRef}
              className="flex-1 overflow-y-auto overscroll-contain p-4"
              onMouseUp={handleTextSelection}
            >
              {(isPodcast ? hasPodcastTranscript : (transcript || documentTranscriptSegments.length > 0)) ? (
                <>
                  {/* Extract button for selected text */}
                  {selectedText && (
                    <div className="sticky top-0 mb-4 p-2 bg-primary/10 rounded-lg flex items-center justify-between">
                      <span className="text-sm text-primary truncate flex-1 mr-2">
                        {selectedText.substring(0, 50)}...
                      </span>
                      <button
                        onClick={createExtractFromSelection}
                        className="px-3 py-1 bg-primary text-primary-foreground text-sm rounded-lg hover:opacity-90"
                      >
                        {t("viewer.extractButton")}
                      </button>
                    </div>
                  )}

                  {/* Transcript segments */}
                  {isPodcast && hasPodcastTranscript && episodeId ? (
                    <PodcastTranscriptViewer
                      episodeId={episodeId}
                      documentId={document.id}
                      segments={podcastDisplaySegments}
                      adIntervals={adIntervals}
                      currentTime={currentTime}
                      onSeek={(timeSec) => {
                        const targetTime = sponsorBlockCuts.length > 0
                          ? mapOriginalTimeToCutTime(timeSec, sponsorBlockCuts)
                          : timeSec;
                        seek(targetTime);
                      }}
                    />
                  ) : (
                  <div className="space-y-2">
                    {(hasPodcastTranscript ? podcastDisplaySegments : (transcript?.segments || documentTranscriptSegments)).map((segment, idx) => {
                      const id = (segment as any).id || `seg-${idx}`;
                      const startTime = (segment as any).startTime ?? (segment as any).start_ms / 1000;
                      const displayTime = sponsorBlockCuts.length > 0
                        ? mapOriginalTimeToCutTime(startTime, sponsorBlockCuts)
                        : startTime;
                      
                      return (
                        <div
                          key={id}
                          id={`segment-${id}`}
                          className={cn(
                            "p-3 rounded-lg cursor-pointer transition-all duration-150",
                            activeSegmentId === id
                              ? "bg-primary/15 border-l-4 border-primary ring-1 ring-primary/30 scale-[1.01]"
                              : "hover:bg-muted/50 border-l-4 border-transparent"
                          )}
                          onClick={() => {
                            const targetTime = sponsorBlockCuts.length > 0
                              ? mapOriginalTimeToCutTime(startTime, sponsorBlockCuts)
                              : startTime;
                            // Optimistically mark this segment active for instant visual
                            // feedback — otherwise the highlight only updates on the next
                            // audio timeupdate (which lags while the new position buffers),
                            // so the tap feels like it did nothing.
                            setActiveSegmentId(id);
                            seek(targetTime);
                          }}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs text-muted-foreground">
                              {audiobookApi.formatDuration(displayTime)}
                            </span>
                            {(segment as any).speaker && (
                              <span className="text-xs text-primary">{(segment as any).speaker}</span>
                            )}
                          </div>
                          <PodcastSegmentText
                            text={segment.text}
                            wordTimings={(segment as any).wordTimings ?? parseTranscriptWordTimings((segment as any).words_json)}
                            currentTime={currentTime}
                            isActive={activeSegmentId === id}
                          />
                        </div>
                      );
                    })}
                  </div>
                  )}

                  {hasPartialAudiobookTranscript && (
                    <div
                      role="status"
                      className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-left"
                    >
                      <p className="text-sm font-semibold text-foreground">
                        {t("viewer.partialTranscript")}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {localQueueIsActive
                          ? t("viewer.transcriptionContinuing", {
                              engine: displayedEngine,
                              progress: localQueueEntry?.progress ?? 0,
                            })
                          : t("viewer.partialTranscriptDescription")}
                      </p>
                      {!localQueueIsActive && (
                        <button
                          type="button"
                          onClick={handleTranscribe}
                          className="mt-3 inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
                        >
                          <Microphone className="h-4 w-4" />
                          {t("viewer.continueTranscriptionWith", { engine: displayedEngine })}
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : isPodcast && (podcastLookupState === "loading" || podcastLookupState === "error") ? (
                <div className="p-6 text-center text-muted-foreground" role={podcastLookupState === "error" ? "alert" : "status"}>
                  <p>{podcastLookupState === "loading" ? "Loading saved transcript…" : podcastLookupError}</p>
                  {podcastLookupState === "error" && (
                    <div className="mt-3 flex flex-wrap justify-center gap-2">
                      <button className="rounded-lg border border-border px-4 py-2" onClick={() => setPodcastRefresh((value) => value + 1)}>
                        Retry loading transcript
                      </button>
                      {(podcastTranscriptStatus === "error" || podcastTranscriptStatus === "unavailable") && (
                        <button className="rounded-lg border border-border px-4 py-2" onClick={handleTranscribe}>
                          Retry transcription
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : isTranscribing ? (
                <div className="flex flex-col items-center justify-center h-full py-16 px-6 text-center animate-[fadeIn_0.3s_ease-out]">
                  <div className="relative mb-6">
                    {/* Glowing outer ring */}
                    <div className="absolute inset-0 rounded-full bg-primary/20 blur-md animate-pulse" />
                    <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-primary to-orange-500 flex items-center justify-center text-white border border-primary/30 shadow-lg">
                      <Microphone className="w-8 h-8 animate-pulse" />
                    </div>
                  </div>
                  <h3 className="font-semibold text-foreground text-lg mb-2">
                    {isPodcast && podcastTranscriptStatus === "pending"
                      ? "Waiting in transcription queue…"
                      : podcastTranscriptionProgress?.status === "downloading" || podcastTranscriptStatus === "downloading"
                      ? "Downloading Audio..."
                      : "Transcribing Audio..."}
                  </h3>
                  <p className="text-sm text-muted-foreground max-w-sm mb-6">
                    {isPodcast
                      ? (podcastTranscriptionProgress?.status === "downloading" || podcastTranscriptStatus === "downloading"
                          ? "Downloading audio file for transcription..."
                          : `Transcribing podcast episode using ${displayedEngine}…`)
                      : (audiobookTranscriptionProgress?.message || `Transcribing audiobook using ${displayedEngine}…`)}
                  </p>

                  {/* Progress bar */}
                  <div className="w-full max-w-xs bg-muted/60 border border-border/40 rounded-full h-2.5 overflow-hidden shadow-inner">
                    <div
                      className="h-full bg-gradient-to-r from-primary to-orange-500 rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${isPodcast ? (podcastTranscriptionProgress?.progress ?? 10) : (audiobookTranscriptionProgress?.progress ?? localQueueEntry?.progress ?? transcriptionProgress ?? 10)}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-primary mt-2">
                    {isPodcast ? (podcastTranscriptionProgress?.progress ?? 10) : (audiobookTranscriptionProgress?.progress ?? localQueueEntry?.progress ?? transcriptionProgress ?? 10)}% Completed
                  </span>
                </div>
              ) : (
                <div className="text-center text-muted-foreground py-8 animate-[fadeIn_0.3s_ease-out]">
                  <TextT className="h-12 w-12 mx-auto mb-3 opacity-50" />
                  <p className="font-medium">{t("viewer.noTranscriptAvailable")}</p>

                  <div className="mt-6 space-y-4">
                    <button
                      onClick={handleTranscribe}
                      className="w-full flex flex-col items-center justify-center gap-1 px-4 py-3 bg-primary text-primary-foreground rounded-xl font-bold hover:opacity-90 transition-all active:scale-98"
                    >
                      <div className="flex items-center gap-2">
                        <Microphone className="w-5 h-5" />
                        {t("viewer.startTranscriptionWith", { engine: displayedEngine })}
                      </div>
                    </button>
                    <p className="text-xs">{t("viewer.transcriptionUses", { engine: displayedEngine })}</p>
                    {displayedTranscriptionResolution?.substitution === "mobile-no-local" && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        {t("viewer.mobileTranscriptionSubstitution")}
                      </p>
                    )}
                    {displayedTranscriptionResolution?.substitution === "on-device-unavailable" && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        {t("viewer.onDeviceTranscriptionFallback")}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      
      {/* Sleep timer popup */}
      {showSleepTimer && (
        <div className="absolute bottom-20 right-4 bg-card border border-border rounded-xl shadow-2xl p-4 z-50 max-w-[280px]">
          <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
            <Moon className="w-4 h-4 text-amber-500 animate-pulse" />
            Sleep Timer
          </h4>
          <div className="grid grid-cols-3 gap-2 mb-3">
            {[5, 15, 30, 45, 60, 90].map(minutes => (
              <button
                key={minutes}
                onClick={() => startSleepTimer(minutes)}
                className="px-2 py-1.5 text-xs bg-muted hover:bg-muted/80 rounded-lg transition-colors font-medium"
              >
                {minutes}m
              </button>
            ))}
          </div>
          <button
            onClick={startChapterSleepTimer}
            className="w-full py-2 text-xs bg-primary/10 text-primary hover:bg-primary/20 rounded-lg transition-colors font-semibold"
          >
            End of Chapter
          </button>
          <button
            onClick={() => setShowSleepTimer(false)}
            className="mt-3 w-full py-1.5 text-xs text-muted-foreground hover:text-foreground font-medium"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Bookmark note modal */}
      {showBookmarkNoteModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[100] p-4">
          <div className="bg-card border border-border rounded-xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowBookmarkNoteModal(false)}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
            
            <h3 className="text-lg font-bold mb-4">Add Bookmark Note</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={bookmarkTitleInput}
                  onChange={(e) => setBookmarkTitleInput(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1">
                  Note
                </label>
                <textarea
                  value={bookmarkNoteInput}
                  onChange={(e) => setBookmarkNoteInput(e.target.value)}
                  placeholder="Enter textual annotation/notes for this timestamp..."
                  rows={3}
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary resize-none"
                />
              </div>
            </div>
            
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowBookmarkNoteModal(false)}
                className="px-4 py-2 border border-border hover:bg-muted text-sm rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={saveBookmarkWithNote}
                className="px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded-lg hover:opacity-90 transition-opacity"
              >
                Save Bookmark
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Extract dialog */}
      <CreateExtractDialog
        isOpen={isExtractDialogOpen}
        onClose={() => {
          setIsExtractDialogOpen(false);
          setSelectedText("");
        }}
        documentId={document.id}
        selectedText={selectedText}
        pageNumber={Math.floor(currentTime)} // Use time as "page" for audio
      />

      {/* Listening Session Inbox — triage hands-free captures (task 8.1). */}
      <ListeningSessionInbox isOpen={showInbox} onClose={() => setShowInbox(false)} />

      {/* Listen Later queue drawer (task 8.4). */}
      <ListenLaterQueue isOpen={showListenLater} onClose={() => setShowListenLater(false)} />

      {/* Chapters sheet — adaptive (bottom sheet on mobile / dialog on desktop).
          Backs the chapter chip above the progress bar and the chapters button in
          the control cluster. Reuses the same chapters data, goToChapter seek
          logic, multi-part selector, and active-chapter highlight as the desktop
          left sidebar. Rendered via portal so it overlays correctly even inside
          the Queue's paged container. */}
      {isPodcast && Array.isArray(podcastChapters) && podcastChapters.length > 0 ? (
        <PodcastChapterSheet
          open={showChaptersSheet}
          onClose={() => setShowChaptersSheet(false)}
          chapters={podcastChapters}
          currentTimeMs={currentTime * 1000}
          onSeek={(startMs) => {
            seek(startMs / 1000);
          }}
          episodeTitle={episodeTitle}
        />
      ) : (
        <ResponsiveDialogSheet
          open={showChaptersSheet}
          onClose={() => setShowChaptersSheet(false)}
          title={t("viewer.chapters")}
          description={
            currentChapter
              ? `${currentChapter.title} · ${audiobookApi.formatDuration(currentChapter.startTime)}`
              : undefined
          }
          closeLabel={t("viewer.chapters")}
          presentation="auto"
          className="max-w-lg"
        >
          {/* Part selector for multi-part books (mirrors the desktop sidebar) */}
          {multiPartInfo && (
            <div className="mb-3 rounded-xl border border-border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground mb-1.5">{t("viewer.selectPart")}</p>
              <select
                value={currentPartIndex}
                onChange={(e) => goToPart(Number(e.target.value))}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-foreground cursor-pointer"
              >
                {multiPartInfo.partFiles.map((part, idx) => {
                  const fileName = part.split(/[/\\]/).pop() || `Part ${idx + 1}`;
                  return (
                    <option key={idx} value={idx}>
                      Part {idx + 1}: {fileName}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="-mx-1 max-h-[60vh] overflow-y-auto">
            {chapters.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                {t("viewer.chapters")}
              </div>
            ) : (
              chapters.map((chapter) => {
                const isActive = currentChapter?.id === chapter.id;
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    onClick={() => goToChapter(chapter)}
                    className={cn(
                      "w-full min-h-[48px] rounded-xl px-3 py-2.5 text-left transition-colors flex items-center gap-3",
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "text-foreground hover:bg-muted active:bg-muted"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {chapter.id}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {chapter.title}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 text-xs tabular-nums",
                        isActive ? "text-primary/80" : "text-muted-foreground"
                      )}
                    >
                      {audiobookApi.formatDuration(chapter.startTime)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </ResponsiveDialogSheet>
      )}

      {/* Podcast ad interval editor */}
      {isPodcast && episodeId && (
        <AdIntervalEditor
          open={showAdEditor}
          onClose={() => setShowAdEditor(false)}
          episodeId={episodeId}
          durationSec={duration}
          currentTimeSec={currentTime}
          adIntervals={adIntervals}
          onIntervalsChanged={(updated) => setAdIntervals(updated)}
          onSeek={(sec) => {
            if (controllerBacked) {
              void runAudioAction((owner) => {
                owner.seekTo?.(sec);
              });
            } else if (audioRef.current) {
              audioRef.current.currentTime = sec;
            }
          }}
        />
      )}

      {/* Floating ad skip notification toast with undo */}
      {adSkipToastInfo && (
        <AdSkipToast
          open={Boolean(adSkipToastInfo)}
          intervalId={adSkipToastInfo.intervalId}
          category={adSkipToastInfo.category}
          brand={adSkipToastInfo.brand}
          fromSec={adSkipToastInfo.fromSec}
          toSec={adSkipToastInfo.toSec}
          onUndo={handleUndoAdSkip}
          onDismiss={() => setAdSkipToastInfo(null)}
        />
      )}
    </div>
  );
}
