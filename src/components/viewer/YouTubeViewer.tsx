import { useSessionPlayback } from "../../lib/learning-runtime/useSessionSurface";
/**
 * YouTube Viewer Component
 * Displays YouTube videos with synchronized transcript and SponsorBlock integration
 */

import { useVideoExtractPlayback } from '../../hooks/useVideoExtractPlayback';
import type { VideoExtract } from '../../api/video-extracts';
import { useState, useEffect, useCallback, useRef, useMemo, useId } from "react";
import { appAudioFocus, type AudioOutputLease } from "../../services/audio/audioFocus";
import { GLOBAL_AUDIO_PLAYBACK_ENABLED } from "../../services/audio/audioPlaybackRollout";
import { acknowledgeVideoPause } from "../../services/audio/videoOutput";
import {
  ArrowCounterClockwise,
  ArrowSquareOut,
  CircleNotch,
  Clock,
  DotsSixVertical,
  Play,
  Scissors,
  ShareNetwork,
  SkipForward,
  Sparkle,
  Stack,
  Warning,
  X,
  YoutubeLogo,
} from "@phosphor-icons/react";
import { useToast } from "../common/Toast";
import { useModal } from "../common/Modal";
import { useDocumentStore } from "../../stores";
import { VideoFeatures } from '../video/VideoFeatures';
import {
  CreateVideoExtractDialog,
  VideoExtractsList,
} from '../video/VideoExtracts';
import { TranscriptSearchState, TranscriptSync, TranscriptSegment } from "../media/TranscriptSync";
import { invokeCommand as invoke, isTauri, isNativeMobile, getPlatform } from "../../lib/tauri";
import { getYouTubeWatchURL, formatDuration } from "../../api/youtube";
import { archiveDocument, getDocumentAuto, updateDocument, updateDocumentProgressAuto } from "../../api/documents";
import { generateYouTubeShareUrl, copyShareLink, parseStateFromUrl } from "../../lib/shareLink";
import { cn } from "../../utils";
import { saveDocumentPosition, timePosition, getDocumentPosition } from "../../api/position";
import { useI18n } from "../../lib/i18n";
import YouTube, { YouTubeProps, YouTubePlayer } from "react-youtube";
import { useSponsorBlock } from "../../hooks/useSponsorBlock";
import { 
  fetchSponsorBlockSegments, 
  SponsorBlockSegment, 
  getCategoryDisplayName
} from "../../api/sponsorblock";
import { extractYouTubeVideoId, resolveEmbedHost, type YouTubeEmbedHost } from "../../utils/youtubeEmbed";
import { isNetworkDebugEnabled } from "../../debug/networkDebug";
import type { WordTiming } from "../../utils/wordTimings";
import { LanguageVideoHost } from "../language/LanguageVideoHost";

/** Wire shape of a caption cue, from either the Tauri backend or the web API. */
interface RawTranscriptSegment {
  text: string;
  start: number;
  duration: number;
  /** Per-word offsets, when the caption track carried them (ASR tracks do). */
  words?: WordTiming[];
}

/**
 * Normalize caption cues into the panel's segment shape.
 *
 * YouTube's auto-captions use a rolling window, so a cue's declared duration
 * routinely runs past the next cue's start. The panel picks the active line with
 * a first-match scan, so overlapping ranges make the highlight jump backwards
 * mid-playback — clamping each cue to end where the next one begins keeps the
 * ranges disjoint and the highlight monotonic.
 */
function toTranscriptSegments(raw: RawTranscriptSegment[]): TranscriptSegment[] {
  return raw.map((seg, i) => {
    const declaredEnd = seg.start + seg.duration;
    const nextStart = raw[i + 1]?.start;
    const end =
      nextStart !== undefined && nextStart > seg.start
        ? nextStart
        : Math.max(declaredEnd, seg.start + 0.5);
    return {
      id: `seg-${i}`,
      start: seg.start,
      end,
      text: seg.text,
      wordTimings: seg.words,
    };
  });
}

interface YouTubeViewerProps {
  videoId: string;
  documentId?: string;
  title?: string;
  onLoad?: (metadata: { duration: number; title: string }) => void;
  onTranscriptStatusChange?: (status: import("../../lib/ai/assistant/scopes").TranscriptAvailabilityStatus) => void;
  onTranscriptLoad?: (segments: Array<{ text: string; start: number; end: number }>) => void;
  onTimeUpdate?: (time: number) => void;
  onSelectionChange?: (text: string) => void;
  onArchive?: () => void;
  initialSeekTime?: number;
  initialEndTime?: number;
  autoPlayOnOpen?: boolean;
  armedExtract?: VideoExtract | null;
  transcriptSearchQuery?: string;
  onTranscriptSearchQueryChange?: (query: string) => void;
  activeTranscriptMatchIndex?: number;
  onTranscriptSearchStateChange?: (state: TranscriptSearchState) => void;
  initialTranscriptHighlightQuery?: string;
  initialTranscriptSegmentId?: string;
  onEnded?: () => void;
  /**
   * When true (embedded in the reading queue on mobile), constrain the video to
   * a fixed ~60% viewport height so there's a transcript/empty zone below it.
   * The YouTube <iframe> swallows touch events, so swiping on the video itself
   * can't reach the queue's swipe-navigate handler — keeping a non-iframe zone
   * visible lets the user swipe there to advance the queue (matching other
   * item types). No effect on desktop or non-mobile.
   */
  compactOnMobile?: boolean;
}

export function YouTubeViewer({
  videoId,
  documentId,
  title,
  onLoad,
  onTranscriptLoad,
  onTranscriptStatusChange,
  onTimeUpdate,
  onSelectionChange,
  onArchive,
  initialSeekTime,
  initialEndTime,
  autoPlayOnOpen,
  armedExtract,
  transcriptSearchQuery,
  onTranscriptSearchQueryChange,
  activeTranscriptMatchIndex,
  onTranscriptSearchStateChange,
  initialTranscriptHighlightQuery,
  initialTranscriptSegmentId,
  onEnded,
  compactOnMobile = false,
}: YouTubeViewerProps) {
  const toast = useToast();
  const modal = useModal();
  const { t } = useI18n();
  const updateDocumentInStore = useDocumentStore((state) => state.updateDocument);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastSavedTimeRef = useRef<number>(0);
  const documentIdRef = useRef(documentId);
  const transcriptGenerationRef = useRef(0);
  const transcriptStatusRef = useRef(onTranscriptStatusChange);
  transcriptStatusRef.current = onTranscriptStatusChange;
  const onTranscriptLoadRef = useRef(onTranscriptLoad);
  const onTranscriptSearchStateChangeRef = useRef(onTranscriptSearchStateChange);
  const onTimeUpdateRef = useRef(onTimeUpdate);
  const titleRef = useRef(title);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showTranscript, setShowTranscript] = useState(() => {
    const saved = localStorage.getItem('transcript-visibility');
    return saved !== 'false';
  });
  const [transcriptLayout, setTranscriptLayout] = useState<'below' | 'side'>('below');
  
  // Resizable transcript panel state
  const [transcriptWidth, setTranscriptWidth] = useState(() => {
    const saved = localStorage.getItem('transcript-panel-width');
    return saved ? parseInt(saved, 10) : 400; // Default 400px
  });
  const [isResizing, setIsResizing] = useState(false);
  const resizeStartXRef = useRef(0);
  const resizeStartWidthRef = useRef(0);

  // Mobile-only: draggable vertical split between the video and transcript.
  // Expressed as the video height as a percentage of the viewport height, so it
  // survives rotation and different devices. Persisted like transcript-panel-width.
  const [mobileVideoHeightPct, setMobileVideoHeightPct] = useState(() => {
    const saved = localStorage.getItem('yt-mobile-video-height-pct');
    const parsed = saved ? parseInt(saved, 10) : NaN;
    return Number.isFinite(parsed) ? Math.max(25, Math.min(80, parsed)) : 58;
  });
  const [isResizingMobileSplit, setIsResizingMobileSplit] = useState(false);
  const mobileSplitStartYRef = useRef(0);
  const mobileSplitStartPctRef = useRef(mobileVideoHeightPct);
  const [transcript, setTranscript] = useState<TranscriptSegment[]>([]);
  const [isLoadingTranscript, setIsLoadingTranscript] = useState(false);
  const [captionImportError, setCaptionImportError] = useState<string | null>(null);
  const [captionLanguage, setCaptionLanguage] = useState("");
  const [transcriptError, setTranscriptError] = useState<string | null>(null);
  // Initialize startTime from initialSeekTime to ensure YouTube player starts at correct position
  const [startTime, setStartTime] = useState(() => {
    if (typeof initialSeekTime === "number" && initialSeekTime >= 0) {
      return initialSeekTime;
    }
    return 0;
  });
  const [resolvedTitle, setResolvedTitle] = useState<string | undefined>(title);
  const titleFetchRef = useRef<string | null>(null);
  const [showInlinePlayer, setShowInlinePlayer] = useState(true);
  const [showArchivePrompt, setShowArchivePrompt] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [playerError, setPlayerError] = useState<{ code: number; message: string } | null>(null);
  const [embedHost, setEmbedHost] = useState<YouTubeEmbedHost>(resolveEmbedHost);
  const [inlinePlaybackLikelyUnsupported, setInlinePlaybackLikelyUnsupported] = useState(false);
  const [forceInlinePlayback, setForceInlinePlayback] = useState(false);
  const extractedVideoId = useMemo(() => extractYouTubeVideoId(videoId) ?? "", [videoId]);
  const [normalizedVideoId, setNormalizedVideoId] = useState(extractedVideoId);
  const networkDebugEnabled = useMemo(() => isNetworkDebugEnabled(), []);
  const effectiveTranscriptSearchQuery = transcriptSearchQuery ?? initialTranscriptHighlightQuery ?? "";
  const isCompactMobile = compactOnMobile && isNativeMobile();

  // SponsorBlock state
  const [segments, setSegments] = useState<SponsorBlockSegment[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const { select: selectExtract, confirm: confirmExtractPlayback, cancel: cancelExtractPlayback } = useVideoExtractPlayback(documentId, armedExtract);
  const outputId = useId();
  const outputLease = useRef<AudioOutputLease | null>(null);
  const outputRequest = useRef(0);
  const outputMounted = useRef(true);
  const requestVideoPlayback = useCallback(async (player: YouTubePlayer | null) => {
    if (!player) return;
    if (!GLOBAL_AUDIO_PLAYBACK_ENABLED) { player.playVideo?.(); return; }
    const request = ++outputRequest.current;
    try {
      const lease = await appAudioFocus.acquire(`youtube:${outputId}`, async () => {
        outputRequest.current++;
        await acknowledgeVideoPause(player, () => outputMounted.current);
      });
      if (!lease.isCurrent() || outputRequest.current !== request || !outputMounted.current) return;
      outputLease.current = lease;
      await player.playVideo();
      if (!lease.isCurrent() || outputRequest.current !== request || !outputMounted.current) {
        player.pauseVideo?.();
      }
    } catch (error) { setPlayerError({ code: -1, message: String(error) }); }
  }, [outputId]);
  useEffect(() => {
    outputMounted.current = true;
    return () => {
      outputMounted.current = false;
      outputRequest.current++;
      if (outputLease.current?.isCurrent()) { playerRef.current?.pauseVideo?.(); outputLease.current.release(); }
    };
  }, []);
  const _lastSkippedSegmentIdRef = useRef<string | null>(null);

  // Premium SponsorBlock Skip Notification overlay states and refs
  const [skipNotification, setSkipNotification] = useState<{
    category: string;
    savedSeconds?: number;
    originalStart?: number;
    originalEnd?: number;
    undoable: boolean;
  } | null>(null);

  const skippedSegmentsRef = useRef<Set<string>>(new Set());
  const temporarilyDisabledSegmentsRef = useRef<Set<string>>(new Set());
  const skipNotificationTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleUndoSkip = useCallback((originalStart: number, originalEnd: number, category: string) => {
    const segment = segments.find(s => s.segment[0] === originalStart);
    if (segment) {
      temporarilyDisabledSegmentsRef.current.add(segment.UUID);
    }
    
    if (playerRef.current) {
      playerRef.current.seekTo(originalStart, true);
      setCurrentTime(originalStart);
      void requestVideoPlayback(playerRef.current);
    }
    
    setSkipNotification(null);
    toast.success("Playing skipped segment: " + getCategoryDisplayName(category as any));
  }, [segments, toast]);

  useEffect(() => {
    return () => {
      if (skipNotificationTimeoutRef.current) {
        clearTimeout(skipNotificationTimeoutRef.current);
      }
    };
  }, []);

  const playerReadyRef = useRef(false);
  const [playerReady, setPlayerReady] = useState(false);
  const desiredStartTimeRef = useRef(0);
  const initialSeekAppliedRef = useRef(false);
  const userInteractedRef = useRef(false);
  const initialSeekAttemptsRef = useRef(0);
  const initialSeekAttemptsDesiredRef = useRef(0);

  // Video features panel state
  const [showVideoFeatures, setShowVideoFeatures] = useState(false);
  const [videoFeaturesWidth, setVideoFeaturesWidth] = useState(() => {
    const saved = localStorage.getItem('video-features-panel-width');
    return saved ? parseInt(saved, 10) : 384; // Default matches w-96
  });
  const [isResizingVideoFeatures, setIsResizingVideoFeatures] = useState(false);
  const videoFeaturesResizeStartXRef = useRef(0);
  const videoFeaturesResizeStartWidthRef = useRef(0);
  const [showCreateExtract, setShowCreateExtract] = useState(false);
  const [extractStartTime, setExtractStartTime] = useState(0);
  const [activeExtractStartTime, setActiveExtractStartTime] = useState<number | null>(null);
  const [activeExtractEndTime, setActiveExtractEndTime] = useState<number | null>(null);

  useEffect(() => {
    if (typeof initialSeekTime !== "number" || !Number.isFinite(initialSeekTime)) {
      setActiveExtractStartTime(null);
      setActiveExtractEndTime(null);
      return;
    }
    setActiveExtractStartTime(initialSeekTime);
    setActiveExtractEndTime(typeof initialEndTime === "number" ? initialEndTime : null);
  }, [initialSeekTime, initialEndTime]);

  const localResumeKey = useMemo(() => {
    // Stored in localStorage as a best-effort fallback when backend/IndexedDB state
    // is missing or stale (e.g. transient persistence issues in dev).
    return documentId ? `youtube-resume:${documentId}` : null;
  }, [documentId]);

  useEffect(() => {
  }, [documentId, initialSeekTime]);

  useEffect(() => {
    documentIdRef.current = documentId;
  }, [documentId]);

  // Reset player ready state when videoId changes
  useEffect(() => {
    setNormalizedVideoId(extractedVideoId);
    playerReadyRef.current = false;
    setPlayerReady(false);
    initialSeekAppliedRef.current = false;
    userInteractedRef.current = false;
    desiredStartTimeRef.current = 0;
    initialSeekAttemptsRef.current = 0;
    initialSeekAttemptsDesiredRef.current = 0;
    setPlayerError(null);
  }, [extractedVideoId]);

  useEffect(() => {
    if (!networkDebugEnabled) return;
    const onMessageError = (event: MessageEvent) => {
      console.error("[YouTubeViewer][postMessage][error]", {
        origin: event.origin,
        data: event.data,
      });
    };
    window.addEventListener("messageerror", onMessageError);
    return () => window.removeEventListener("messageerror", onMessageError);
  }, [networkDebugEnabled]);

  // Track document switches: only re-resolve host/error states when switching to a different document,
  // preserving showInlinePlayer = true on initial mount so inline playback works immediately.
  const prevDocIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevDocIdRef.current !== null && prevDocIdRef.current !== documentId) {
      setPlayerError(null);
      setForceInlinePlayback(false);
      setEmbedHost(resolveEmbedHost());
    }
    prevDocIdRef.current = documentId ?? null;
  }, [documentId, videoId]);

  useEffect(() => {
    if (normalizedVideoId) return;
    setShowInlinePlayer(false);
  }, [normalizedVideoId]);

  // Preflight: WebKitGTK builds often lack H.264/MP4 codecs, causing YouTube to show
  // "Your browser can't play this video." Provide a clear fallback message.
  useEffect(() => {
    if (!isTauri()) return;
    try {
      const v = document.createElement("video");
      const h264 = v.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"');
      const anyMp4 = v.canPlayType("video/mp4");
      const likelyUnsupported = !h264 && !anyMp4;
      setInlinePlaybackLikelyUnsupported(likelyUnsupported);
      if (likelyUnsupported) {
        console.warn("[YouTubeViewer] Inline playback may be unsupported (missing MP4/H.264 codecs).");
      }
    } catch {
      setInlinePlaybackLikelyUnsupported(false);
    }
  }, []);

  useEffect(() => {
    onTranscriptLoadRef.current = onTranscriptLoad;
  }, [onTranscriptLoad]);

  useEffect(() => {
    onTranscriptSearchStateChangeRef.current = onTranscriptSearchStateChange;
  }, [onTranscriptSearchStateChange]);

  useEffect(() => {
    onTimeUpdateRef.current = onTimeUpdate;
  }, [onTimeUpdate]);

  useEffect(() => {
    titleRef.current = title;
    setResolvedTitle(title);
  }, [title]);

  // Persist transcript visibility to localStorage
  useEffect(() => {
    localStorage.setItem('transcript-visibility', String(showTranscript));
  }, [showTranscript]);

  // Persist transcript width to localStorage
  useEffect(() => {
    localStorage.setItem('transcript-panel-width', String(transcriptWidth));
  }, [transcriptWidth]);

  // Persist video features width to localStorage
  useEffect(() => {
    localStorage.setItem('video-features-panel-width', String(videoFeaturesWidth));
  }, [videoFeaturesWidth]);

  useEffect(() => {
    const hasQuery = !!effectiveTranscriptSearchQuery.trim();
    const hasSegmentId = !!initialTranscriptSegmentId;
    if (!hasQuery && !hasSegmentId) {
      return;
    }
    setShowTranscript(true);
  }, [activeTranscriptMatchIndex, effectiveTranscriptSearchQuery, initialTranscriptSegmentId]);

  useEffect(() => {
    if (!onTranscriptSearchStateChangeRef.current || isLoadingTranscript) return;

    const normalizedQuery = effectiveTranscriptSearchQuery.trim().toLowerCase();
    const matches = normalizedQuery
      ? transcript.filter((segment) => segment.text.toLowerCase().includes(normalizedQuery))
      : [];
    const resolvedActiveMatchIndex = matches.length > 0
      ? Math.max(0, Math.min(matches.length - 1, activeTranscriptMatchIndex ?? 0))
      : -1;

    onTranscriptSearchStateChangeRef.current({
      available: transcript.length > 0 && !transcriptError,
      query: effectiveTranscriptSearchQuery,
      totalMatches: matches.length,
      activeMatchIndex: resolvedActiveMatchIndex,
      activeSegmentId: resolvedActiveMatchIndex >= 0 ? matches[resolvedActiveMatchIndex].id : null,
    });
  }, [
    activeTranscriptMatchIndex,
    effectiveTranscriptSearchQuery,
    isLoadingTranscript,
    transcript,
    transcriptError,
  ]);

  const handleResizeStart = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    setIsResizing(true);

    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    resizeStartXRef.current = clientX;
    resizeStartWidthRef.current = transcriptWidth;

    // Add resize cursor to body
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';
  }, [transcriptWidth]);

  // Mobile vertical split drag: dragging the grip DOWN grows the video,
  // dragging UP grows the transcript. Computed against viewport height (vh).
  const handleMobileSplitResizeStart = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizingMobileSplit(true);
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    mobileSplitStartYRef.current = clientY;
    mobileSplitStartPctRef.current = mobileVideoHeightPct;
    document.body.style.cursor = 'ns-resize';
    document.body.style.userSelect = 'none';
  }, [mobileVideoHeightPct]);

  const handleVideoFeaturesResizeStart = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    setIsResizingVideoFeatures(true);

    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    videoFeaturesResizeStartXRef.current = clientX;
    videoFeaturesResizeStartWidthRef.current = videoFeaturesWidth;

    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';
  }, [videoFeaturesWidth]);

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent | TouchEvent) => {
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const delta = resizeStartXRef.current - clientX; // Inverted: dragging left increases width
      const newWidth = Math.max(250, Math.min(800, resizeStartWidthRef.current + delta));
      setTranscriptWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('touchmove', handleMouseMove);
    window.addEventListener('touchend', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleMouseMove);
      window.removeEventListener('touchend', handleMouseUp);
    };
  }, [isResizing]);

  // Mobile vertical split drag effect. Uses { passive: false } on touchmove so
  // we can preventDefault and stop the page / transcript from scrolling while
  // the user drags the divider.
  useEffect(() => {
    if (!isResizingMobileSplit) return;

    const handleMove = (e: MouseEvent | TouchEvent) => {
      e.preventDefault();
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
      const deltaPct = ((clientY - mobileSplitStartYRef.current) / window.innerHeight) * 100;
      const next = Math.max(25, Math.min(80, mobileSplitStartPctRef.current + deltaPct));
      setMobileVideoHeightPct(next);
    };

    const handleEnd = () => {
      setIsResizingMobileSplit(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      localStorage.setItem('yt-mobile-video-height-pct', String(mobileVideoHeightPct));
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchmove', handleMove, { passive: false });
    window.addEventListener('touchend', handleEnd);

    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleMove);
      window.removeEventListener('touchend', handleEnd);
    };
  }, [isResizingMobileSplit, mobileVideoHeightPct]);

  useEffect(() => {
    if (!isResizingVideoFeatures) return;

    const handleMouseMove = (e: MouseEvent | TouchEvent) => {
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const delta = videoFeaturesResizeStartXRef.current - clientX; // Dragging left increases width
      const newWidth = Math.max(300, Math.min(900, videoFeaturesResizeStartWidthRef.current + delta));
      setVideoFeaturesWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsResizingVideoFeatures(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('touchmove', handleMouseMove);
    window.addEventListener('touchend', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleMouseMove);
      window.removeEventListener('touchend', handleMouseUp);
    };
  }, [isResizingVideoFeatures]);
  const sponsorBlock = useSponsorBlock();

  // Ask only for the categories the user enabled: requesting a category we are
  // about to discard still tells the service the user is watching this video.
  const sponsorBlockCategoriesKey = sponsorBlock.enabledCategories.join(",");

  useEffect(() => {
    if (!normalizedVideoId) return;
    // `enabled` gates the request, not just the skip: with it off the video id
    // must not leave the device at all.
    if (!sponsorBlock.canFetch) {
      setSegments([]);
      return;
    }

    let cancelled = false;
    const loadSegments = async () => {
      const fetchedSegments = await fetchSponsorBlockSegments(
        normalizedVideoId,
        sponsorBlock.enabledCategories,
        sponsorBlock.cacheDurationHours
      );
      if (!cancelled) setSegments(sponsorBlock.filterSegments(fetchedSegments));
    };

    loadSegments();
    return () => {
      cancelled = true;
    };
    // `sponsorBlock.enabledCategories` is a fresh array every render, so the
    // effect keys off its joined form instead — the same set produces the same
    // string, and the fetch only re-runs when the selection actually changes.
  }, [normalizedVideoId, sponsorBlock.canFetch, sponsorBlockCategoriesKey, sponsorBlock.cacheDurationHours]);

  const loadTranscript = useCallback(async (forceRefresh = false) => {
    if (!normalizedVideoId) return;

    const generation = ++transcriptGenerationRef.current;
    setTranscript([]);
    onTranscriptLoadRef.current?.([]);
    transcriptStatusRef.current?.("loading");
    setIsLoadingTranscript(true);
    setTranscriptError(null);
    try {
      const { resolveTranscript } = await import("../../lib/transcript/sourceChain");
      const result = await resolveTranscript(normalizedVideoId, undefined, { documentId, forceRefresh });
      if (generation !== transcriptGenerationRef.current) return;
      const segments = toTranscriptSegments(result.segments);
      const fetchedDuration = segments[segments.length - 1]?.end || 0;
      transcriptStatusRef.current?.(segments.length ? "ready-full" : "unavailable");
      setTranscript(segments);
      setDuration(fetchedDuration);

      // Notify parent component of transcript load
      onTranscriptLoadRef.current?.(segments);
      onLoad?.({ duration: fetchedDuration, title: titleRef.current || "" });
    } catch (error) {
      if (generation !== transcriptGenerationRef.current) return;
      const unavailable = String(error).includes("No local transcript");
      transcriptStatusRef.current?.(unavailable ? "unavailable" : "failed");
      setTranscriptError(unavailable ? "" : String(error));
      setTranscript([]);
      onTranscriptLoadRef.current?.([]);
      onTranscriptSearchStateChangeRef.current?.({
        available: false,
        query: effectiveTranscriptSearchQuery,
        totalMatches: 0,
        activeMatchIndex: -1,
        activeSegmentId: null,
      });
    } finally {
      if (generation === transcriptGenerationRef.current) setIsLoadingTranscript(false);
    }
  }, [documentId, effectiveTranscriptSearchQuery, normalizedVideoId, onLoad]);

  useEffect(() => {
    loadTranscript();
    const retry = (event: Event) => {
      if ((event as CustomEvent).detail?.documentId === documentId) void loadTranscript(true);
    };
    window.addEventListener("plethora:retry-transcript", retry);
    return () => { transcriptGenerationRef.current++; window.removeEventListener("plethora:retry-transcript", retry); };
  }, [documentId, loadTranscript]);

  // Resolve YouTube title
  useEffect(() => {
    if (!normalizedVideoId || !documentId) return;
    const currentTitle = (titleRef.current || "").trim();
    const looksLikeUrl = currentTitle.startsWith("http") || currentTitle.startsWith("YouTube:");
    if (!looksLikeUrl) return;
    if (titleFetchRef.current === normalizedVideoId) return;

    titleFetchRef.current = normalizedVideoId;
    (async () => {
      try {
        const response = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${normalizedVideoId}`);
        if (!response.ok) return;
        const data = await response.json();
        if (!data?.title) return;
        setResolvedTitle(data.title);
        // `update_document` deserializes `updates` as a whole Document, so the
        // resolved title must ride on a full payload — a bare `{ title }`
        // partial is rejected before the command runs.
        const current = await getDocumentAuto(documentId);
        if (!current) return;
        await updateDocument(documentId, { ...current, title: data.title });
      } catch (error) {
        console.warn("Failed to resolve YouTube title:", error);
      }
    })();
  }, [documentId, normalizedVideoId]);

  useEffect(() => {
    if (typeof initialSeekTime === "number" && initialSeekTime >= 0) return;
    const state = parseStateFromUrl();
    if (state.time !== undefined) {
      setStartTime(state.time);
      desiredStartTimeRef.current = state.time;
      initialSeekAppliedRef.current = false;
    }
  }, [videoId, initialSeekTime]);

  // Explicit initial seek (command palette jump)
  useEffect(() => {
    if (typeof initialSeekTime !== "number" || initialSeekTime < 0) return;
    setStartTime(initialSeekTime);
    desiredStartTimeRef.current = initialSeekTime;
    initialSeekAppliedRef.current = false;
    setShowInlinePlayer(true);
  }, [videoId, initialSeekTime]);

  useEffect(() => {
    if (!documentId) return;
    if (typeof initialSeekTime === "number" && initialSeekTime >= 0) {
      return;
    }

    (async () => {
      try {
        // Prefer unified position API (works even if legacy current_page isn't being updated yet).
        const position = await getDocumentPosition(documentId);
        if (position?.type === "time" && typeof position.seconds === "number" && position.seconds >= 3) {
          const savedTime = position.seconds;
          setStartTime(savedTime);
          desiredStartTimeRef.current = savedTime;
          initialSeekAppliedRef.current = false;
          if (playerReadyRef.current && playerRef.current) {
            playerRef.current.seekTo(savedTime, true);
          }
          return;
        }

        // Fallback: compare localStorage vs document fields by timestamp so stale
        // local entries never shadow newer synced positions.
        let localCandidate: { seconds: number; updatedAt: number } | null = null;
        if (localResumeKey) {
          const raw = localStorage.getItem(localResumeKey);
          if (raw) {
            try {
              const parsed = JSON.parse(raw) as { seconds?: number; updatedAt?: number };
              const seconds = typeof parsed.seconds === "number" ? parsed.seconds : 0;
              if (seconds >= 1) {
                localCandidate = {
                  seconds,
                  updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
                };
              }
            } catch (e) {
              console.warn("[YouTubeViewer] Failed to parse local resume position:", e);
            }
          }
        }

        const doc = await getDocumentAuto(documentId);
        const docTime = doc?.current_page ?? doc?.currentPage;
        const docUpdatedAt = doc?.dateModified ? new Date(doc.dateModified).getTime() : 0;
        const chosenTime =
          docTime !== null && docTime !== undefined && docTime >= 1 &&
          (!localCandidate || docUpdatedAt >= localCandidate.updatedAt)
            ? docTime
            : localCandidate?.seconds;

        if (chosenTime !== undefined && chosenTime >= 1) {
          setStartTime(chosenTime);
          desiredStartTimeRef.current = chosenTime;
          initialSeekAppliedRef.current = false;
          if (playerReadyRef.current && playerRef.current) {
            playerRef.current.seekTo(chosenTime, true);
          }
        }
      } catch (error) {
        console.error("Failed to load saved position:", error);
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- initialSeekTime/localResumeKey intentionally omitted to avoid re-loading position
  }, [documentId]);

  const tryApplyInitialSeek = useCallback(async (_reason: string) => {
    const desired = desiredStartTimeRef.current;
    const player = playerRef.current;
    if (!playerReadyRef.current || !player) return;
    if (userInteractedRef.current) return;
    if (desired <= 0) return;
    if (initialSeekAppliedRef.current) return;

    if (initialSeekAttemptsDesiredRef.current !== desired) {
      initialSeekAttemptsDesiredRef.current = desired;
      initialSeekAttemptsRef.current = 0;
    }
    if (initialSeekAttemptsRef.current >= 8) {
      // Avoid retry loops; user can still manually seek via transcript/extract actions.
      initialSeekAppliedRef.current = true;
      return;
    }

    try {
      const current = await player.getCurrentTime();
      if (Number.isFinite(current) && Math.abs(current - desired) <= 1.5) {
        initialSeekAppliedRef.current = true;
        return;
      }
    } catch {
      // Ignore and attempt seek anyway.
    }

    try {
      initialSeekAttemptsRef.current += 1;
      await player.seekTo(desired, true);
    } catch (error) {
      console.error("[YouTubeViewer] Failed to apply initial seek:", error);
      return;
    }

    // Verify (and re-apply once) because YouTube sometimes ignores an early seek
    // until the player has transitioned states.
    window.setTimeout(() => {
      void tryApplyInitialSeek("verify");
    }, 250);
  }, []);

  // Seek when startTime changes and player is ready
  // This handles the case where saved position loads after player is ready
  useEffect(() => {
    if (startTime > 0) {
      desiredStartTimeRef.current = startTime;
      void tryApplyInitialSeek("startTimeEffect");
    }
  }, [startTime, tryApplyInitialSeek]);

  const saveCurrentPosition = useCallback(async (time: number) => {
    const currentDocumentId = documentIdRef.current;
    if (!currentDocumentId) return;
    if (Math.abs(time - lastSavedTimeRef.current) < 1) return;

    try {
      await updateDocumentProgressAuto(currentDocumentId, Math.floor(time));
      await saveDocumentPosition(currentDocumentId, timePosition(Math.floor(time), duration));
      if (localResumeKey) {
        localStorage.setItem(localResumeKey, JSON.stringify({ seconds: Math.floor(time), updatedAt: Date.now() }));
      }
      lastSavedTimeRef.current = time;
    } catch (error) {
      console.error("Failed to save position:", error);
    }
  }, [duration, localResumeKey]);

  // Monitor playback for SponsorBlock segments and position saving
  useEffect(() => {
    if (!isPlaying || !playerRef.current) return;

    // Use a longer interval to reduce cross-origin iframe calls
    // 1000ms is sufficient for position updates and segment checking
    const intervalId = setInterval(async () => {
      try {
        const time = await playerRef.current.getCurrentTime();
        setCurrentTime(time);

        onTimeUpdateRef.current?.(time);

        // Save position periodically (throttled inside saveCurrentPosition)
        saveCurrentPosition(time);

        // Important: don't let SponsorBlock seek override a pending resume seek.
        const pendingInitialSeek =
          desiredStartTimeRef.current > 0 &&
          !initialSeekAppliedRef.current &&
          !userInteractedRef.current;

        if (!pendingInitialSeek && sponsorBlock.canSkip && segments.length > 0) {
          for (const segment of segments) {
            const [start, end] = segment.segment;

            // If current time is within a segment and we haven't just skipped it
            if (time >= start && time < end) {
              if (!skippedSegmentsRef.current.has(segment.UUID) && !temporarilyDisabledSegmentsRef.current.has(segment.UUID)) {
                skippedSegmentsRef.current.add(segment.UUID);

                // Skip segment
                playerRef.current.seekTo(end, true);
                setCurrentTime(end);

                // Show floating glassmorphic notification
                if (sponsorBlock.showNotifications) {
                  setSkipNotification({
                    category: segment.category,
                    savedSeconds: Math.round(end - start),
                    originalStart: start,
                    originalEnd: end,
                    undoable: true,
                  });
                }

                if (skipNotificationTimeoutRef.current) clearTimeout(skipNotificationTimeoutRef.current);
                skipNotificationTimeoutRef.current = setTimeout(() => {
                  setSkipNotification(null);
                }, 4000);

                break;
              }
            }
          }
        }

        if (
          activeExtractStartTime !== null
          && activeExtractEndTime !== null
          && activeExtractEndTime > activeExtractStartTime
          && time >= activeExtractEndTime
        ) {
          playerRef.current.seekTo(activeExtractStartTime, true);
          void requestVideoPlayback(playerRef.current);
        }
      } catch {
        // Ignore errors from player (e.g. if it's not ready)
      }
    }, 1000); // Increased from 500ms to 1000ms to reduce cross-origin calls

    return () => clearInterval(intervalId);
  }, [
    isPlaying,
    segments,
    saveCurrentPosition,
    toast,
    activeExtractStartTime,
    activeExtractEndTime,
    sponsorBlock.canSkip,
    sponsorBlock.showNotifications,
  ]);

  // Lightweight time-only poll. The 1s interval above deliberately runs the
  // expensive work (SponsorBlock checks, position persistence) at a low rate to
  // limit cross-origin iframe calls — but that leaves transcript active-segment
  // detection up to a second stale. This faster poll reads ONLY getCurrentTime
  // (and forwards onTimeUpdate) so the transcript can follow the spoken word
  // promptly. WebKitGTK on Linux is prone to origin-mismatch errors, so it gets
  // a gentler cadence there.
  //
  // Word-level highlighting needs a much smoother clock than this, but polling
  // faster wouldn't provide one: getCurrentTime() is only refreshed by the
  // player's cross-origin messages (a few times a second), so extra calls just
  // re-read a stale value. The transcript panel interpolates between these
  // samples instead — see useKaraokeClock in TranscriptSync.
  useEffect(() => {
    if (!showInlinePlayer || !playerReady || !playerRef.current) return;
    const isLinux = getPlatform() === "linux";
    const pollMs = isLinux ? 500 : 250;
    const intervalId = setInterval(async () => {
      try {
        const player = playerRef.current;
        if (!player) return;

        let currentState = -1;
        try {
          if (typeof player.getPlayerState === "function") {
            currentState = await player.getPlayerState();
          }
        } catch {
          // ignore state check error
        }

        // Sync playing state if player reports playing (1) or paused (2/0)
        if (currentState === 1 && !isPlaying) {
          setIsPlaying(true);
        } else if ((currentState === 2 || currentState === 0) && isPlaying) {
          setIsPlaying(false);
        }

        // Poll current time when playing (1), buffering (3), or isPlaying state is true
        if (isPlaying || currentState === 1 || currentState === 3) {
          const time = await player.getCurrentTime();
          if (typeof time === "number" && Number.isFinite(time)) {
            if (currentState === 1) confirmExtractPlayback(time);
            setCurrentTime(time);
            onTimeUpdateRef.current?.(time);
          }
        }
      } catch {
        // Ignore — player not ready or cross-origin hiccup.
      }
    }, pollMs);
    return () => clearInterval(intervalId);
  }, [isPlaying, playerReady, showInlinePlayer]);

  // Seek to time - opens video at specific timestamp
  const handleSeek = useCallback((time: number, endTime?: number) => {
    userInteractedRef.current = true;
    initialSeekAppliedRef.current = true;
    setCurrentTime(time);
    setStartTime(time);
    desiredStartTimeRef.current = time;
    saveCurrentPosition(time);

    // Reset SponsorBlock tracking for segments after the new seek position
    if (segments.length > 0) {
      segments.forEach(seg => {
        if (seg.segment[0] > time) {
          skippedSegmentsRef.current.delete(seg.UUID);
          temporarilyDisabledSegmentsRef.current.delete(seg.UUID);
        }
      });
    }
    setSkipNotification(null);

    if (typeof endTime === "number" && endTime > time) {
      setActiveExtractStartTime(time);
      setActiveExtractEndTime(endTime);
    } else {
      setActiveExtractStartTime(null);
      setActiveExtractEndTime(null);
    }

    if (showInlinePlayer && playerRef.current) {
      playerRef.current.seekTo(time, true);
      void requestVideoPlayback(playerRef.current);
    } else {
      setShowInlinePlayer(true);
    }

    toast.success(t("viewer.seeking"), t("viewer.startingAt", { time: formatTime(time) }));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- resolvedTitle/title unused but harmless in deps; t is i18n stable
  }, [resolvedTitle, title, saveCurrentPosition, toast, showInlinePlayer, segments]);
  useEffect(() => {
    const seek = (event: Event) => {
      const detail = (event as CustomEvent<{ documentId?: string; seconds: number }>).detail;
      if (detail?.documentId === documentId && Number.isFinite(detail.seconds)) handleSeek(detail.seconds);
    };
    window.addEventListener("plethora:assistant-seek", seek);
    return () => window.removeEventListener("plethora:assistant-seek", seek);
  }, [documentId, handleSeek]);

  useEffect(() => {
    const onLanguageRangeReplay = (event: Event) => {
      const detail = (event as CustomEvent<{
        documentId?: string;
        mediaId?: string;
        startMs?: number;
        endMs?: number;
      }>).detail;
      if (!detail || typeof detail.startMs !== "number" || typeof detail.endMs !== "number") return;
      const matchesTarget = detail.documentId
        ? detail.documentId === documentId || detail.mediaId === normalizedVideoId
        : Boolean(detail.mediaId && (detail.mediaId === normalizedVideoId || detail.mediaId === documentId));
      if (!matchesTarget) return;
      const startSec = Math.max(0, detail.startMs / 1000);
      const endSec = Math.max(startSec, detail.endMs / 1000);
      handleSeek(startSec, endSec > startSec ? endSec : undefined);
    };
    window.addEventListener("plethora-language-original-audio-range", onLanguageRangeReplay);
    return () => window.removeEventListener("plethora-language-original-audio-range", onLanguageRangeReplay);
  }, [documentId, handleSeek, normalizedVideoId]);

  const handlePauseFromLanguageHost = useCallback(() => {
    try {
      playerRef.current?.pauseVideo?.();
    } catch {
      // Ignore cross-origin / unready player errors.
    }
  }, []);

  const handlePlaybackRateFromLanguageHost = useCallback((rate: number) => {
    if (!Number.isFinite(rate) || rate <= 0) return;
    setPlaybackRate(rate);
    try {
      playerRef.current?.setPlaybackRate?.(rate);
    } catch {
      // Ignore cross-origin / unready player errors.
    }
  }, []);


  // Format time for display
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // Share video with current timestamp
  const handleShare = async () => {
    const shareUrl = generateYouTubeShareUrl(normalizedVideoId, currentTime);
    const success = await copyShareLink(shareUrl);
    if (success) {
      toast.success(t("viewer.linkCopied"), t("viewer.linkCopiedTimestamp"));
    } else {
      toast.error(t("viewer.failedToCopy"), t("viewer.couldNotCopyLink"));
    }
  };

  const handlePlayVideo = () => {
    if (!normalizedVideoId) {
      toast.error(t("viewer.invalidYouTubeUrlToast"), t("viewer.invalidYouTubeUrlDesc"));
      return;
    }
    const videoDuration = duration;
    const isNearEnd = videoDuration > 0 && startTime >= videoDuration - 1.5;
    if (isNearEnd) {
      setStartTime(0);
      desiredStartTimeRef.current = 0;
      initialSeekAppliedRef.current = true;
    }
    setForceInlinePlayback(true);
    setShowInlinePlayer(true);
  };

  const handleArchiveVideo = useCallback(async () => {
    if (!documentId || isArchiving) return;
    setIsArchiving(true);
    try {
      await archiveDocument(documentId, true);
      updateDocumentInStore(documentId, { isArchived: true });
      toast.success(t("viewer.archived"), t("viewer.archivedDesc"));
      setShowArchivePrompt(false);
      onArchive?.();
    } catch (error) {
      toast.error(t("viewer.archiveFailed"), error instanceof Error ? error.message : t("viewer.archiveFailedDesc"));
    } finally {
      setIsArchiving(false);
    }
  }, [documentId, isArchiving, onArchive, t, toast, updateDocumentInStore]);

  const handleReplay = useCallback(() => {
    setShowArchivePrompt(false);
    setHasEnded(false);
    if (playerRef.current) {
      playerRef.current.seekTo(0, true);
      void requestVideoPlayback(playerRef.current);
    }
  }, []);

  // Video features handlers
  const handleOpenCreateExtract = useCallback(() => {
    setExtractStartTime(currentTime);
    setShowCreateExtract(true);
  }, [currentTime]);

  const handleExtractCreated = useCallback(() => {
    setShowCreateExtract(false);
    toast.success(t("viewer.videoExtractCreated"));
  }, [toast]);

  // Listen for app-wide Ctrl+E extract-text shortcut
  useEffect(() => {
    const handleExtractText = () => {
      if (showCreateExtract) return;
      handleOpenCreateExtract();
    };
    window.addEventListener("extract-text", handleExtractText);
    return () => window.removeEventListener("extract-text", handleExtractText);
  }, [showCreateExtract, handleOpenCreateExtract]);

  // YouTube Player Event Handlers
  const onPlayerReady = (event: any) => {
    playerRef.current = event.target;
    playerReadyRef.current = true;
    setPlayerReady(true);
    try {
      const iframe = event?.target?.getIframe?.() as HTMLIFrameElement | undefined;
      if (iframe) {
        iframe.setAttribute(
          "allow",
          "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        );
        iframe.setAttribute("allowfullscreen", "true");
        iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
        if (networkDebugEnabled) {
        }
      }
    } catch (error) {
      if (networkDebugEnabled) {
        console.warn("[YouTubeViewer] Failed to inspect iframe element:", error);
      }
    }
    try {
      const rate = event?.target?.getPlaybackRate?.();
      if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) setPlaybackRate(rate);
    } catch {
      // Rate is a nicety for the transcript clock; default 1x is fine.
    }
    void (async () => {
      try {
        const playerDuration = await event.target.getDuration();
        if (typeof playerDuration === "number" && playerDuration > 0) {
          setDuration(playerDuration);
          const desired = desiredStartTimeRef.current;
          if (desired >= playerDuration - 1.5) {
            setStartTime(0);
            desiredStartTimeRef.current = 0;
            initialSeekAppliedRef.current = true;
            try {
              await event.target.seekTo(0, true);
            } catch (seekError) {
              console.warn("[YouTubeViewer] Failed to seek to 0 on ready:", seekError);
            }
          }
        }
      } catch {
        // Ignore duration failures.
      }
      void tryApplyInitialSeek("onReady");
    })();

    if (autoPlayOnOpen) {
      try {
        void requestVideoPlayback(event.target);
      } catch {
        // Autoplay may be blocked by browser policies.
      }
    }
  };

  // Playback speed feeds the transcript's word-level highlight clock, which
  // interpolates between the coarse getCurrentTime() samples below.
  const onPlaybackRateChange = (event: any) => {
    const rate = typeof event?.data === "number" ? event.data : 1;
    if (Number.isFinite(rate) && rate > 0) setPlaybackRate(rate);
  };

  const reportSessionPlayback = useSessionPlayback();
  const onPlayerStateChange = (event: any) => {
    if (event.data === 1 && GLOBAL_AUDIO_PLAYBACK_ENABLED && !outputLease.current?.isCurrent()) {
      event.target.pauseVideo();
      void requestVideoPlayback(event.target);
      return;
    }
    reportSessionPlayback(event.data === 1, async () => {
      const position = await event.target.getCurrentTime();
      await event.target.pauseVideo();
      if (Number.isFinite(position)) await saveCurrentPosition(position);
    }, documentIdRef.current ?? undefined, undefined, event.data === 0);
    // Player states: -1 (unstarted), 0 (ended), 1 (playing), 2 (paused), 3 (buffering), 5 (video cued)
    setIsPlaying(event.data === 1);
    
    if (event.data === 1) { // Playing
      void tryApplyInitialSeek("statePlaying");
      if (hasEnded) {
        setHasEnded(false);
      }
      if (showArchivePrompt) {
        setShowArchivePrompt(false);
      }
      // Ensure duration is set
      void (async () => {
        try {
          const d = await event.target.getDuration();
          if (typeof d === "number" && d > 0) setDuration(d);
        } catch {
          // Ignore.
        }
      })();
    } else if (event.data === 5) { // Video cued
      void tryApplyInitialSeek("stateCued");
    } else if (event.data === 0) { // Ended
      outputLease.current?.release();
      outputLease.current = null;
      setHasEnded(true);
      setShowArchivePrompt(true);
      if (duration > 0) {
        saveCurrentPosition(duration);
      }
      onEnded?.();
    }
  };

  const onPlayerError = (event: any) => {
    cancelExtractPlayback();
    const code = typeof event?.data === "number" ? event.data : -1;

    if ((code === 101 || code === 150 || code === 153) && embedHost === "https://www.youtube-nocookie.com") {
      console.warn("[YouTubeViewer] Embedded playback blocked on youtube-nocookie. Retrying with youtube.com host.");
      setEmbedHost("https://www.youtube.com");
      setPlayerError(null);
      return;
    }

    const message =
      code === 5
        ? t("viewer.youTubePlaybackFailed")
        : code === 101 || code === 150 || code === 153
          ? t("viewer.videoCannotPlayEmbedded")
          : code === 100
            ? t("viewer.videoUnavailable")
            : t("viewer.youTubePlaybackError");

    console.warn("[YouTubeViewer] Player error:", { code, message });
    setPlayerError({ code, message });
  };

  const displayTitle = resolvedTitle || title || t("viewer.youTubeVideo");

  // WebKitGTK (Linux AppImage) serves pages from http://localhost:<random-port>,
  // causing "Unable to post message to https://www.youtube.com" errors because
  // the dynamic localhost origin mismatches during postMessage validation.
  // Omit origin parameter for Tauri and mobile environments as custom app schemes (tauri.localhost, tauri://)
  // cause origin mismatch validation errors in YouTube iframe API and cause blank player screens.
  const omitOrigin = isTauri() || isNativeMobile() || !window.location.origin || window.location.origin.includes('tauri');

  const youtubeOpts: YouTubeProps['opts'] = {
    host: embedHost,
    height: '100%',
    width: '100%',
    playerVars: {
      autoplay: 1,
      start: Math.floor(startTime),
      enablejsapi: 1,
      modestbranding: 1,
      rel: 0,
      playsinline: 1,
      ...(!omitOrigin ? { origin: window.location.origin } : {}),
    },
  };

  // Calculate video container style based on layout
  const getVideoContainerStyle = () => {
    // Mobile queue mode: cap the video height so a non-iframe zone (transcript /
    // letterbox) stays visible below it. The YouTube <iframe> swallows touch
    // events, so the queue's swipe-to-navigate handler only works outside the
    // iframe — keeping part of the screen iframe-free lets the user swipe there
    // to advance, matching every other item type. The split is draggable
    // (mobileVideoHeightPct); no effect on desktop.
    if (isCompactMobile) {
      // Fixed share of the viewport; the content area below is flex:1 and takes the
      // remainder, so dragging this taller or shorter resizes the transcript to match.
      return {
        height: `${mobileVideoHeightPct}vh`,
        maxHeight: `${mobileVideoHeightPct}vh`,
        flex: "none",
      };
    }
    if (transcriptLayout === 'side' && showTranscript) {
      return {
        // In side mode, use flex to fill available height
        // No padding-bottom needed as the container uses h-full
        flex: 1,
      };
    }
    return {
      width: "100%",
      aspectRatio: "16 / 9",
      flex: "none",
    };
  };

  return (
    <div className={`relative flex h-full min-h-0 overflow-hidden bg-background ${transcriptLayout === 'side' && showTranscript ? 'flex-row' : 'flex-col'}`}>
      {!normalizedVideoId && (
        <div className="p-3 text-sm bg-destructive/10 border-b border-destructive/30 text-destructive">
          {t("viewer.invalidYouTubeUrl", { videoId })} <code>{videoId}</code>
        </div>
      )}
      {/* Video Player Container */}
      <div
        ref={containerRef}
        className={`relative bg-black flex-shrink-0 overflow-hidden transition-all duration-300 ${transcriptLayout === 'side' && showTranscript ? 'h-full' : 'w-full'}`}
        style={getVideoContainerStyle()}
      >
        {/* Premium SponsorBlock Skip Notification Overlay */}
        {skipNotification && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top duration-300">
            <div className="px-4 py-3 bg-card/85 backdrop-blur-md border border-border/60 rounded-2xl shadow-xl flex items-center gap-3.5 max-w-sm sm:max-w-md ring-1 ring-black/5">
              <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm flex-shrink-0 animate-pulse">
                <Sparkle className="h-5.5 w-5.5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-foreground tracking-wide uppercase opacity-90 text-left">
                  SponsorBlock
                </p>
                <p className="text-sm font-medium text-muted-foreground truncate leading-normal text-left">
                  {skipNotification.undoable
                    ? `Auto-skipped: ${getCategoryDisplayName(skipNotification.category as any)} (${skipNotification.savedSeconds}s)`
                    : `Sponsored segment cut (${skipNotification.savedSeconds}s saved!)`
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
        {/* Inline Player */}
        {showInlinePlayer ? (
          <div className="absolute inset-0 w-full h-full">
            <YouTube
              key={`${normalizedVideoId}:${embedHost}`}
              videoId={normalizedVideoId}
              opts={youtubeOpts}
              onReady={onPlayerReady}
              onStateChange={onPlayerStateChange}
              onPlaybackRateChange={onPlaybackRateChange}
              onError={onPlayerError}
              className="absolute inset-0 w-full h-full"
              iframeClassName="w-full h-full border-0"
            />
            {playerError && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center p-4">
                <div className="w-full max-w-lg rounded-xl bg-background border border-border shadow-2xl p-5">
                  <div className="flex items-start gap-3">
                    <Warning className="w-5 h-5 text-yellow-500 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-foreground">
                        {t("viewer.inlinePlaybackFailed")}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {playerError.message} (code {playerError.code})
                      </div>
                      {inlinePlaybackLikelyUnsupported && (
                        <div className="text-xs text-muted-foreground mt-2">
                          {t("viewer.missingH264Codecs")}
                        </div>
                      )}
                      <div className="mt-4 flex flex-col sm:flex-row gap-2">
                        <a
                          href={getYouTubeWatchURL(normalizedVideoId)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 bg-gray-800 hover:bg-gray-700 text-white px-4 py-2 rounded-lg transition-colors font-medium border border-gray-700"
                        >
                          <ArrowSquareOut className="w-4 h-4" />
                          {t("viewer.openInBrowser")}
                        </a>
                        <button
                          onClick={() => {
                            setPlayerError(null);
                            setShowInlinePlayer(false);
                          }}
                          className="inline-flex items-center justify-center gap-2 bg-muted hover:bg-muted/80 text-foreground px-4 py-2 rounded-lg transition-colors font-medium"
                        >
                          <X className="w-4 h-4" />
                          {t("viewer.close")}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="absolute inset-0 w-full h-full bg-gradient-to-b from-gray-900 to-black flex items-center justify-center overflow-hidden">
            <div className={cn(
              "text-center max-w-xl w-full min-h-0",
              isCompactMobile ? "h-full p-3 flex flex-col justify-center gap-3" : "p-6"
            )}>
              {/* Thumbnail */}
              <div 
                className={cn(
                  "relative group cursor-pointer rounded-xl overflow-hidden shadow-2xl flex-shrink min-h-0",
                  isCompactMobile ? "mb-0" : "mb-6"
                )}
                onClick={handlePlayVideo}
              >
                <img
                  src={`https://img.youtube.com/vi/${normalizedVideoId}/maxresdefault.jpg`}
                  alt={displayTitle}
                  className={cn(
                    "w-full aspect-video object-cover",
                    isCompactMobile && "max-h-[34vh]"
                  )}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = `https://img.youtube.com/vi/${normalizedVideoId}/hqdefault.jpg`;
                  }}
                />
                {/* Play button overlay */}
                <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition-colors flex items-center justify-center">
                  <div className={cn(
                    "bg-red-600 rounded-full flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform",
                    isCompactMobile ? "w-14 h-14" : "w-20 h-20"
                  )}>
                    <Play className={cn("text-white ml-1", isCompactMobile ? "w-7 h-7" : "w-10 h-10")} />
                  </div>
                </div>
                {/* Resume badge */}
                {startTime > 0 && (
                  <div className="absolute bottom-4 left-4 bg-black/70 text-white px-3 py-1 rounded-full text-sm flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    {t("viewer.resumeFrom", { time: formatTime(startTime) })}
                  </div>
                )}
                
                {/* Segments badge */}
                {segments.length > 0 && (
                  <div className="absolute bottom-4 right-4 bg-black/70 text-white px-3 py-1 rounded-full text-sm flex items-center gap-2">
                    <SkipForward className="w-4 h-4" />
                    {t("viewer.skippableSegments", { count: segments.length })}
                  </div>
                )}
              </div>

              {/* Title */}
              <h3 className={cn(
                "text-white font-semibold line-clamp-2 flex-shrink-0",
                isCompactMobile ? "text-sm leading-snug mb-0" : "text-lg mb-2"
              )}>
                {displayTitle}
              </h3>

              {/* Action buttons */}
              <div className={cn(
                "flex justify-center flex-shrink-0",
                isCompactMobile ? "flex-row gap-2" : "flex-col sm:flex-row gap-3"
              )}>
                <button
                  onClick={() => {
                    handlePlayVideo();
                  }}
                  className={cn(
                    "inline-flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors font-medium shadow-lg shadow-red-600/20",
                    isCompactMobile ? "flex-1 min-w-0 px-3 py-2 text-sm" : "px-6 py-3"
                  )}
                >
                  <Play className={cn("flex-shrink-0", isCompactMobile ? "w-4 h-4" : "w-5 h-5")} />
                  <span className="truncate">{startTime > 0 ? t("viewer.resumeFrom", { time: formatTime(startTime) }) : t("viewer.playVideo")}</span>
                </button>
                
                <button
                  onClick={handleShare}
                  className={cn(
                    "inline-flex items-center justify-center gap-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors font-medium border border-gray-700",
                    isCompactMobile ? "w-11 px-0 py-2" : "px-6 py-3"
                  )}
                  title={t("viewer.share")}
                >
                  <ShareNetwork className={cn(isCompactMobile ? "w-4 h-4" : "w-5 h-5")} />
                  {!isCompactMobile && t("viewer.share")}
                </button>

                <a
                  href={getYouTubeWatchURL(normalizedVideoId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    "inline-flex items-center justify-center gap-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors font-medium border border-gray-700",
                    isCompactMobile ? "w-11 px-0 py-2" : "px-6 py-3"
                  )}
                  title={t("viewer.browser")}
                >
                  <ArrowSquareOut className={cn(isCompactMobile ? "w-4 h-4" : "w-5 h-5")} />
                  {!isCompactMobile && t("viewer.browser")}
                </a>
              </div>

              {inlinePlaybackLikelyUnsupported && !forceInlinePlayback && (
                <div className="mt-4 mx-auto max-w-lg rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3 text-left">
                  <div className="flex items-start gap-2">
                    <Warning className="w-4 h-4 text-yellow-500 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm text-foreground font-medium">
                        {t("viewer.inlinePlaybackMayNotWork")}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {t("viewer.machineLacksMp4Support")}
                      </div>
                      <button
                        onClick={() => {
                          setForceInlinePlayback(true);
                          setShowInlinePlayer(true);
                        }}
                        className="mt-2 inline-flex items-center justify-center gap-2 bg-muted hover:bg-muted/80 text-foreground px-3 py-1.5 rounded-md transition-colors text-sm"
                      >
                        {t("viewer.tryInlineAnyway")}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {showArchivePrompt && documentId && (
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-xl bg-background border border-border shadow-2xl p-6 text-center">
              <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-red-600/10 flex items-center justify-center">
                <YoutubeLogo className="w-6 h-6 text-red-600" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">{t("viewer.finishedWatching")}</h3>
              <p className="text-sm text-muted-foreground mb-5">
                {t("viewer.archiveVideoDesc")}
              </p>
              <div className="flex flex-col gap-2">
                <button
                  onClick={handleArchiveVideo}
                  disabled={isArchiving}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-60"
                >
                  {isArchiving ? <CircleNotch className="w-4 h-4 animate-spin" /> : <span>{t("viewer.archiveVideo")}</span>}
                </button>
                <button
                  onClick={() => setShowArchivePrompt(false)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-muted hover:bg-muted/80 text-foreground transition-colors"
                >
                  {t("viewer.keepInQueue")}
                </button>
                <button
                  onClick={handleReplay}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                >
                  {t("viewer.replay")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {transcript.length > 0 && (
        <LanguageVideoHost
          videoId={normalizedVideoId}
          documentId={documentId}
          sourceFingerprint={`${normalizedVideoId}:${transcript.length}:${duration}`}
          segments={transcript}
          currentTime={currentTime}
          onSeek={handleSeek}
          onPause={handlePauseFromLanguageHost}
          onPlaybackRateChange={handlePlaybackRateFromLanguageHost}
          playbackRate={playbackRate}
          frameCaptureAvailable={false}
        />
      )}

      {/* Mobile vertical split handle — drag up to grow the transcript,
          down to grow the video. Only in compact (queue) mobile mode. */}
      {isCompactMobile && showTranscript && (
        <div
          className={`w-full h-2.5 flex-shrink-0 relative z-10 ${isResizingMobileSplit ? 'bg-primary' : 'bg-border'} cursor-ns-resize transition-colors`}
          onMouseDown={handleMobileSplitResizeStart}
          onTouchStart={handleMobileSplitResizeStart}
          title={t("viewer.dragToResize")}
        >
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 p-1 rounded bg-background/90 shadow-sm">
            <DotsSixVertical className="w-3 h-3 text-muted-foreground" />
          </div>
        </div>
      )}

      {/* Resize handle - only in side mode with transcript visible */}
      {transcriptLayout === 'side' && showTranscript && (
        <div
          className={`w-1 flex-shrink-0 relative z-10 ${isResizing ? 'bg-primary' : 'bg-border hover:bg-primary/50'} cursor-ew-resize transition-colors`}
          onMouseDown={handleResizeStart}
          onTouchStart={handleResizeStart}
          title={t("viewer.dragToResize")}
        >
          {/* Visual grip indicator */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 p-1 rounded bg-background/80 shadow-sm">
            <DotsSixVertical className="w-3 h-3 text-muted-foreground" />
          </div>
        </div>
      )}

      {/* Content area with transcript toggle */}
      <div
        className="flex flex-col min-h-0 overflow-hidden"
        style={
          isCompactMobile
            // Fill whatever the video leaves. `.mobile-main-content` is already
            // bounded to `100% - var(--shell-mobile-nav-height)`, so it stops exactly
            // at the bottom nav — no viewport arithmetic and no bottom padding needed
            // here. Doing either double-counts the nav and leaves a dead strip above it.
            ? { flex: 1, minHeight: 0 }
            : transcriptLayout === 'side' && showTranscript
              ? { width: transcriptWidth }
              : { flex: 1 }
        }
      >
        {/* Video info and transcript */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Video info header */}
          <div className={cn("border-b border-border flex-shrink-0", isCompactMobile ? "p-2.5" : "p-4")}>
            <div className={cn("flex justify-between gap-2", isCompactMobile ? "items-center" : "items-start")}>
              <div className="flex-1 min-w-0">
                <h2 className={cn("font-semibold text-foreground line-clamp-2", isCompactMobile ? "text-sm leading-snug" : "text-lg mb-1")}>
                  {displayTitle}
                </h2>
                {!isCompactMobile && (
                <div className="flex items-center gap-3 text-sm text-muted-foreground">
                  {duration > 0 && <span>{t("viewer.duration", { duration: formatDuration(duration) })}</span>}
                  {segments.length > 0 && (
                    <span className="flex items-center gap-1 text-green-600">
                      <SkipForward className="w-3 h-3" />
                      {t("viewer.sponsorBlockEnabled")}
                    </span>
                  )}
                </div>
                )}
              </div>

              <div className={cn("flex items-center flex-shrink-0", isCompactMobile ? "gap-1" : "gap-2 ml-4")}>
                {startTime >= 3 && (
                  <button
                    onClick={() => {
                      userInteractedRef.current = true;
                      initialSeekAppliedRef.current = true;
                      desiredStartTimeRef.current = startTime;
                      setCurrentTime(startTime);
                      if (playerRef.current && showInlinePlayer) {
                        playerRef.current.seekTo(startTime, true);
                        void requestVideoPlayback(playerRef.current);
                      } else {
                        setShowInlinePlayer(true);
                      }
                    }}
                    className="px-3 py-1.5 text-sm bg-muted hover:bg-muted/80 rounded-md transition-colors flex items-center gap-2"
                    title={t("viewer.resumeFrom", { time: formatTime(startTime) })}
                  >
                    <Clock className="w-4 h-4" />
                    {!isCompactMobile && <span className="font-medium">{t("viewer.resume")}</span>}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatTime(startTime)}
                    </span>
                  </button>
                )}

                {/* Video Features panel button */}
                {documentId && (
                  <button
                    onClick={() => setShowVideoFeatures(!showVideoFeatures)}
                    className={cn(
                      "text-sm rounded-md transition-colors flex items-center gap-2",
                      isCompactMobile ? "p-2" : "px-3 py-1.5",
                      showVideoFeatures ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/80 text-foreground"
                    )}
                    title={t("viewer.videoFeatures")}
                  >
                    <Stack className="w-4 h-4" />
                    {!isCompactMobile && <span className="font-medium">{t("viewer.panels")}</span>}
                  </button>
                )}

                {/* Layout toggle - only show when transcript is visible */}
                {showTranscript && !isCompactMobile && (
                  <button
                    onClick={() => setTranscriptLayout(transcriptLayout === 'below' ? 'side' : 'below')}
                    className="px-3 py-1.5 text-sm bg-muted hover:bg-muted/80 rounded-md transition-colors flex items-center gap-2"
                    title={transcriptLayout === 'below' ? t("viewer.switchToSideBySide") : t("viewer.switchToStacked")}
                  >
                    <span className="text-xs">{transcriptLayout === 'below' ? '↔' : '↕'}</span>
                  </button>
                )}

                {/* Transcript toggle button */}
                <button
                  onClick={() => setShowTranscript(!showTranscript)}
                  className={cn(
                    "text-sm bg-muted hover:bg-muted/80 rounded-md transition-colors flex items-center gap-2",
                    isCompactMobile ? "p-2" : "px-3 py-1.5"
                  )}
                  title={showTranscript ? t("viewer.hideTranscript") : t("viewer.showTranscript")}
                >
                  {!isCompactMobile && <span className="font-medium">{showTranscript ? t("viewer.hideTranscript") : t("viewer.showTranscript")}</span>}
                  <span className="text-xs text-muted-foreground">
                    {showTranscript ? "▼" : "▶"}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Transcript panel - fills available space */}
          {showTranscript && (
            <details className="shrink-0 px-3 py-1 text-sm border-b border-border">
              <summary className="cursor-pointer py-2">{t("viewer.importCaptions")}</summary>
              <div className="flex flex-wrap items-center gap-2 pb-2">
                <input className="w-28 rounded bg-muted px-2 py-1" maxLength={35}
                  aria-label={t("viewer.captionLanguage")} placeholder={t("viewer.captionLanguage")}
                  value={captionLanguage} onChange={(event) => setCaptionLanguage(event.target.value)} />
                <input type="file" accept=".srt,.vtt,.txt" className="max-w-full"
                  aria-label={t("viewer.importCaptions")}
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file || !normalizedVideoId) return;
                    const confirmed = await modal.confirm(t("viewer.confirmCaptionRights"));
                    if (!confirmed) return;
                    const generation = transcriptGenerationRef.current;
                    setCaptionImportError(null);
                    try {
                      const { importLocalCaptions } = await import("../../lib/transcript/sourceChain");
                      await importLocalCaptions(normalizedVideoId, documentId, file, captionLanguage, true);
                      if (generation === transcriptGenerationRef.current) await loadTranscript();
                    } catch (error) {
                      if (generation === transcriptGenerationRef.current) setCaptionImportError(String(error));
                    }
                  }} />
                {captionImportError && <p role="alert">{captionImportError}</p>}
              </div>
            </details>
          )}
          {showTranscript && (
            <div className="flex-1 min-h-0 overflow-hidden">
              {isLoadingTranscript ? (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  <div className="flex flex-col items-center gap-3">
                    <CircleNotch className="w-6 h-6 animate-spin" />
                    <span className="text-sm">{t("viewer.loadingTranscript")}</span>
                  </div>
                </div>
              ) : transcriptError ? (
                <div className="flex items-center justify-center h-full p-6">
                  <div className="text-center max-w-md">
                    <Warning className="w-8 h-8 text-yellow-500 mx-auto mb-3" />
                    <h3 className="text-sm font-medium text-foreground mb-2">{t("viewer.transcriptUnavailable")}</h3>
                    <p className="text-xs text-muted-foreground">{transcriptError}</p>
                  </div>
                </div>
              ) : transcript.length === 0 ? (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  <div className="text-center">
                    <p className="text-sm">{t("viewer.noTranscriptForVideo")}</p>
                  </div>
                </div>
              ) : (
                <TranscriptSync
                  segments={transcript}
                  currentTime={currentTime}
                  documentId={documentId}
                  onSeek={handleSeek}
                  onSelectionChange={onSelectionChange}
                  className="flex-1 min-h-0"
                  searchQuery={effectiveTranscriptSearchQuery}
                  onSearchQueryChange={onTranscriptSearchQueryChange}
                  activeMatchIndex={activeTranscriptMatchIndex}
                  onSearchStateChange={onTranscriptSearchStateChange}
                  highlightQuery={effectiveTranscriptSearchQuery}
                  highlightedSegmentId={initialTranscriptSegmentId}
                  compact={isCompactMobile}
                  isPlaying={isPlaying}
                  playbackRate={playbackRate}
                  languageSourceId={documentId}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Video Features Slide-over Panel */}
      {showVideoFeatures && documentId && (
        <div
          className="absolute top-0 right-0 h-full bg-card border-l border-border shadow-xl z-50 flex flex-col"
          style={{ width: videoFeaturesWidth }}
        >
          {/* Resize handle */}
          <div
            className={`absolute left-0 top-0 h-full w-1 ${isResizingVideoFeatures ? 'bg-primary' : 'bg-border hover:bg-primary/50'} cursor-ew-resize transition-colors`}
            onMouseDown={handleVideoFeaturesResizeStart}
            onTouchStart={handleVideoFeaturesResizeStart}
            title={t("viewer.dragToResize")}
          >
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 p-1 rounded bg-background/80 shadow-sm">
              <DotsSixVertical className="w-3 h-3 text-muted-foreground" />
            </div>
          </div>
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-border">
            <h3 className="text-lg font-semibold text-foreground">{t("viewer.videoFeaturesTitle")}</h3>
            <button
              onClick={() => setShowVideoFeatures(false)}
              className="p-1 hover:bg-muted rounded transition-colors"
            >
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto">
            {/* Video Features Component (Bookmarks, Chapters, Transcript) */}
            <div className="p-4 border-b border-border">
              <VideoFeatures
                documentId={documentId}
                currentTime={currentTime}
                duration={duration}
                onSeek={handleSeek}
              />
            </div>

            {/* Video Extracts Section */}
            <div className="p-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Scissors className="w-4 h-4" />
                  Video Extracts
                </h4>
                <button
                  onClick={handleOpenCreateExtract}
                  className="px-3 py-1 bg-primary text-primary-foreground text-sm rounded-md hover:opacity-90 transition-opacity flex items-center gap-1"
                >
                  <Scissors className="w-3 h-3" />
                  New
                </button>
              </div>
              <VideoExtractsList
                documentId={documentId}
                onPlayExtract={(extract) => { selectExtract(extract); handleSeek(extract.start_time, extract.end_time); }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Create Video Extract Dialog */}
      <CreateVideoExtractDialog
        documentId={documentId || ''}
        documentTitle={displayTitle}
        isOpen={showCreateExtract}
        initialStartTime={extractStartTime}
        initialEndTime={extractStartTime > 0 ? extractStartTime + 60 : undefined}
        onClose={() => setShowCreateExtract(false)}
        onCreate={handleExtractCreated}
      />
    </div>
  );
}
