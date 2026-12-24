import { compareManualQueueOrder, resolveDisplaySlider } from "../utils/queueManualOrder";
import { admitAndExecuteCommand } from "./pwa/capabilities";
import { browserChatCompletion, prepareBrowserContextRequest } from "./browserLlmTransport";
import { registerBrowserLanguageHandlers } from "./browserLanguageBackend";
import { registerBrowserSmartFeedHandlers } from "./browserSmartFeedsBackend";
/**
 * Browser backend command handlers
 * Maps Tauri command names to IndexedDB operations
 */

import * as db from './database.js';
import { readerContext, submit as submitReadingStop, type Command as ReadingCommand } from "./readingContinuation/storage";
import { browserVideoExtractCommand, listBrowserVideoExtractCandidates } from './browserVideoExtracts';
import { createBrowserAssistantCard } from './browserAssistantCards';
import { claimBrowserAudioOwner, commitBrowserAudioCheckpoint, getBrowserAudioCheckpoint, getBrowserAudioSession, saveBrowserAudioSession } from '../services/audio/browserAudioCheckpoints';
import type { AudioCheckpoint, AudioSourceKey, SavedAudioSession } from '../types/audioEdition';
import { browserCaptureSourceUrl, hasShareCaptureEvidence, shareCaptureSourceUrl } from '../utils/captureSource';
import { DEFAULT_COLLECTION_ID } from '../types/collection';
import { ARENA_MODEL_LABEL_ORDER } from "./schedulerCatalog";
import {
    isAdaptiveScheduler,
    isClassicScheduler,
    isPrecisionScheduler,
    normalizeArenaModelId,
    normalizeSchedulerId,
} from "./schedulerIdentity";
import { getBrowserFile } from './browser-file-store';
import { parseAnkiPackage, convertAnkiToLearningItems } from '../utils/ankiParserBrowser';
import {
    getDemoContentStatus,
    importDemoContentManually,
} from '../lib/demoContent';
import * as pdfjsLib from 'pdfjs-dist';
import ePub from 'epubjs';
import {
    nextStatesWithElapsedDays,
    type Fsrs7MemoryState,
    type Fsrs7ScheduleOptions,
} from '../algorithms/fsrs7';
import { useSettingsStore } from '../stores/settingsStore';
import { useLLMProvidersStore } from '../stores/llmProvidersStore';
import { resolveFsrsParamsForScope } from '../utils/fsrsScope';
import { getDefaultFsrsParameters, normalizeFsrsParameters } from '../utils/fsrsParameters';
import { parseAdaptiveState, adaptiveReview, ratingToAdaptiveGrade } from './adaptiveScheduler';
import {
    parsePrecisionState,
    precisionPreviewIntervals,
    precisionPreviewGradeResults,
    precisionReview,
    STABILITY_MAX,
    currentDayFromCe,
    type PrecisionCollectionState,
} from './precisionScheduler';
import { parsePrecisionCollectionState } from './precisionCollection';
import {
    ARENA_MODEL_ORDER,
    type ArenaSelection,
    type ArenaPreviewSet,
} from '../api/review';
import { v4 as uuidv4 } from 'uuid';
import {
    canonicalizeLanguageTag,
    DEFAULT_LANGUAGE_PROFILE_SCOPE,
    DEFAULT_PROFILE_PREFERENCES,
    DEFAULT_PROFILE_PROCESSING_CONFIG,
    isValidBcp47,
    type DetectionEvidence,
    type LanguageProfile,
    type LanguageProfileAssociation,
    type LanguageProfileExport,
    type LanguageProfileSyncEnvelope,
} from '../types/languageProfile';
import type {
    EncounterBatchResult,
    EncounterInput,
    LanguageLexicalEntry,
    LanguageLookupEvent,
    LanguageOccurrence,
    LanguageLexiconExport,
    LegacyLookupRecord,
    LexicalEntryOverride,
    LexiconPage,
    LookupInput,
} from '../types/languageLexicon';
import type {
    KnownWordImportPreview,
    KnownWordImportRecord,
    LanguageKnowledgeEvidenceEvent,
    LanguageKnowledgeEvidenceInput,
    LanguageKnowledgeExport,
    LanguageKnowledgeStateChange,
    LanguageKnowledgeStateHistory,
    LanguageKnowledgeStateSnapshot,
    LanguageMemorizationLink,
    LanguageMemorizationLinkInput,
} from '../types/languageKnowledge';
import { getPositionProgress, type DocumentPosition } from '../types/position';
import { extractYouTubeVideoId } from '../utils/youtubeEmbed';
import {
    getRecentlyViewedIds,
} from './queueSession';
import {
    fetchPlaylistInfo,
    importPlaylistVideos,
    isYouTubeApiEnabled,
    extractPlaylistId,
} from './youtubeDataApi';
import { normalizeOpenAICompatibleBaseUrl, providerAllowsKeylessAccess, providerRequiresApiKey } from '../utils/llmProviderUtils';
import type { ModelPricing } from '../api/llm';
import {
    fetchAndParsePodcastFeed,
    parsedFeedToRecords,
} from './podcastFeedParser';
import pdfWorkerUrl from '../workers/pdfjs.worker?worker&url';

// Use the same compiled bootstrap worker chunk as PDFViewer (single worker
// asset per build — pointing at pdf.worker.min.mjs here used to emit a second
// ~1 MB copy of the PDF.js worker). PDF.js constructs its real module Worker
// from this URL. Known limitation: the chunk carries no module exports (Vite
// strips worker-entry signatures), so PDF.js's same-thread fake-worker
// fallback can't resolve WorkerMessageHandler from it via import() — that
// fallback only matters on browsers without module-worker support, which the
// PWA target does not serve (the Tauri path has an explicit recovery hook in
// PDFViewer.ensureFakeWorkerModuleLoaded).
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// Suppress verbose PDF.js warnings (Unicode mismatch, unknown glyph name, etc.)
// Only show errors, not warnings or info messages
(pdfjsLib as unknown as { GlobalWorkerOptions: { verbosity: number } }).GlobalWorkerOptions.verbosity = 0;

type CommandHandler = (args: Record<string, unknown>) => Promise<unknown>;


/**
 * Extract text content from an EPUB file
 */
async function extractEpubText(data: ArrayBuffer): Promise<string> {
    try {
        const book = ePub(data);
        await book.ready;

        const spine = book.spine as { items?: Array<{ href: string }>; spineItems?: Array<{ href: string }> };
        const textParts: string[] = [];

        // Get all spine items (chapters)
        const spineItems = spine.items || spine.spineItems || [];

        for (let i = 0; i < spineItems.length; i++) {
            const item = spineItems[i];
            try {
                const doc = await book.load(item.href);
                if (doc) {
                    const container = document.createElement('div');
                    if (typeof doc === 'string') {
                        container.innerHTML = doc;
                    } else if (doc instanceof Document) {
                        container.innerHTML = doc.body?.innerHTML || '';
                    }

                    const text = container.innerText || container.textContent || '';
                    const cleanedText = text
                        .replace(/\s+/g, ' ')
                        .trim();

                    if (cleanedText && cleanedText.length > 50) {
                        textParts.push(`[Chapter ${i + 1}]\n${cleanedText}`);
                    }
                }
            } catch (chapterError) {
                console.warn(`[Browser] Failed to extract text from EPUB chapter ${i + 1}:`, chapterError);
            }
        }

        book.destroy();
        return textParts.join('\n\n');
    } catch (error) {
        console.warn('[Browser] EPUB text extraction failed:', error);
        return '';
    }
}

/**
 * Extract text content from a PDF file
 */
async function extractPdfText(data: ArrayBuffer): Promise<string> {
    try {
        const loadingTask = pdfjsLib.getDocument({ data, verbosity: 0 });
        const pdfDoc = await loadingTask.promise;
        const numPages = pdfDoc.numPages;
        const textParts: string[] = [];

        for (let pageNum = 1; pageNum <= numPages; pageNum++) {
            try {
                const page = await pdfDoc.getPage(pageNum);
                const textContent = await page.getTextContent();
                const pageText = textContent.items
                    .map((item: any) => ('str' in item ? item.str : ''))
                    .join(' ')
                    .replace(/\s+/g, ' ')
                    .trim();
                if (pageText) {
                    textParts.push(`[Page ${pageNum}]\n${pageText}`);
                }
            } catch (pageError) {
                console.warn(`[Browser] Failed to extract text from page ${pageNum}:`, pageError);
            }
        }

        return textParts.join('\n\n');
    } catch (error) {
        console.warn('[Browser] PDF text extraction failed:', error);
        return '';
    }
}

// Helper to convert snake_case DB objects to camelCase frontend objects
function toCamelCase(obj: unknown): unknown {
    if (obj === undefined || obj === null) {
        return obj;
    }
    if (Array.isArray(obj)) {
        return obj.map(v => toCamelCase(v));
    } else if (typeof obj === 'object' && obj !== null) {
        return Object.keys(obj).reduce((result, key) => {
            const camelKey = key.replace(/_([a-z])/g, (g) => g[1].toUpperCase());
            result[camelKey] = toCamelCase((obj as Record<string, unknown>)[key]);
            return result;
        }, {} as Record<string, unknown>);
    }
    return obj;
}

function localScheduleKey(value: string): string | null {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return null;
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isInBrowserCollection(record: { collection_id?: string }, collectionId: string): boolean {
    const defaultScope = collectionId === 'default' || collectionId === DEFAULT_COLLECTION_ID;
    if (!record.collection_id) return defaultScope;
    return record.collection_id === collectionId ||
        (defaultScope && (record.collection_id === 'default' || record.collection_id === DEFAULT_COLLECTION_ID));
}

const DAY_MS = 24 * 60 * 60 * 1000;

function resolveFsrs7Weights(context?: { activeDeckId?: string | null; tags?: string[] }): number[] {
    const fsrsParams = resolveFsrsParamsForScope({
        settings: useSettingsStore.getState().settings,
        activeDeckId: context?.activeDeckId,
        tags: context?.tags ?? [],
    });
    return normalizeFsrsParameters(fsrsParams.personalizedWeights) ?? getDefaultFsrsParameters();
}

function resolveFsrs7ScheduleOptions(context?: {
    activeDeckId?: string | null;
    tags?: string[];
}): Fsrs7ScheduleOptions {
    const fsrsParams = resolveFsrsParamsForScope({
        settings: useSettingsStore.getState().settings,
        activeDeckId: context?.activeDeckId,
        tags: context?.tags ?? [],
    });
    return {
        desiredRetention: fsrsParams.desiredRetention ?? 0.9,
        maximumInterval: fsrsParams.maximumInterval ?? 36500,
    };
}

type FsrsRatingKey = 'again' | 'hard' | 'good' | 'easy';

function ratingToFsrsKey(rating: number): FsrsRatingKey {
    switch (rating) {
        case 1:
            return 'again';
        case 2:
            return 'hard';
        case 3:
            return 'good';
        case 4:
            return 'easy';
        default:
            return 'good';
    }
}

function elapsedDaysSince(lastReview: string | undefined, now: Date): number {
    if (!lastReview) {
        return 0;
    }
    return Math.max(0, (now.getTime() - new Date(lastReview).getTime()) / 86_400_000);
}

function memoryStateFromValues(
    stability?: number,
    difficulty?: number,
    stabilityFast?: number,
): Fsrs7MemoryState | null {
    if (!stability || !difficulty) {
        return null;
    }
    return {
        stability,
        difficulty,
        stability_fast: stabilityFast ?? stability * 0.8,
    };
}

function memoryStateFromLearningItem(item: db.LearningItem): Fsrs7MemoryState | null {
    return memoryStateFromValues(
        item.memory_state?.stability,
        item.memory_state?.difficulty,
        item.memory_state?.stability_fast,
    );
}

function memoryStateFromDocument(doc: db.Document): Fsrs7MemoryState | null {
    return memoryStateFromValues(doc.stability, doc.difficulty);
}

function memoryStateFromExtract(extract: db.Extract): Fsrs7MemoryState | null {
    return memoryStateFromValues(
        extract.memory_state?.stability,
        extract.memory_state?.difficulty,
        extract.memory_state?.stability_fast,
    );
}

// Classic algorithm state for browser/PWA
interface Classic2State {
    ease_factor: number;
    interval: number;
    repetitions: number;
}

function parseClassic2State(algorithmState: string | undefined): Classic2State {
    if (algorithmState) {
        try {
            const parsed = JSON.parse(algorithmState);
            if (parsed && typeof parsed.ease_factor === 'number') {
                return parsed as Classic2State;
            }
        } catch { /* ignore */ }
    }
    return { ease_factor: 2.5, interval: 0, repetitions: 0 };
}

function classic2NextInterval(state: Classic2State, rating: number): Classic2State {
    const quality = rating <= 1 ? 0 : rating === 2 ? 3 : rating === 3 ? 4 : 5;
    const newState = { ...state };

    if (quality < 3) {
        newState.repetitions = 0;
        newState.interval = 0;
    } else {
        newState.repetitions += 1;
        switch (newState.repetitions) {
            case 1: newState.interval = 1; break;
            case 2: newState.interval = 6; break;
            default: newState.interval = state.interval * state.ease_factor; break;
        }
        const q = quality;
        newState.ease_factor += 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02);
        if (newState.ease_factor < 1.3) newState.ease_factor = 1.3;
    }
    return newState;
}

async function applySm2ReviewBrowser(item: db.LearningItem, rating: number, algorithmType?: string): Promise<db.LearningItem> {
    const state = parseClassic2State(item.algorithm_state);
    const newState = classic2NextInterval(state, rating);
    const now = new Date();
    const intervalSeconds = newState.interval * 86400 * 1000;
    const nextDue = new Date(now.getTime() + intervalSeconds);

    const failed = rating <= 1;
    const graduated = newState.interval >= 1.0;
    const nextState = failed ? 'relearning'
        : graduated ? 'review'
        : item.state === 'new' ? 'learning' : item.state;

    return db.updateLearningItem(item.id, {
        due_date: nextDue.toISOString(),
        interval: newState.interval,
        ease_factor: newState.ease_factor,
        last_review_date: now.toISOString(),
        review_count: (item.review_count || 0) + 1,
        lapses: failed ? (item.lapses || 0) + 1 : item.lapses || 0,
        state: nextState,
        algorithm_state: JSON.stringify(newState),
        algorithm_type: algorithmType || 'classic',
    });
}

async function applySm18ReviewBrowser(item: db.LearningItem, rating: number, algorithmType?: string): Promise<db.LearningItem> {
    const state = parseAdaptiveState(item.algorithm_state);
    const now = new Date();

    // Compute elapsed days since last review
    let elapsedDays = 0;
    if (item.last_review_date) {
        elapsedDays = (now.getTime() - new Date(item.last_review_date).getTime()) / (86400 * 1000);
    }

    const grade = ratingToAdaptiveGrade(rating);
    const result = adaptiveReview(state, grade, elapsedDays);

    const intervalMs = result.new_interval * 86400 * 1000;
    const nextDue = new Date(now.getTime() + intervalMs);

    const failed = grade < 3;
    const nextState = failed ? 'relearning'
        : result.new_interval >= 1.0 ? 'review'
        : item.state === 'new' ? 'learning' : item.state;

    return db.updateLearningItem(item.id, {
        due_date: nextDue.toISOString(),
        interval: result.new_interval,
        last_review_date: now.toISOString(),
        review_count: (item.review_count || 0) + 1,
        lapses: result.state.lapses,
        state: nextState,
        memory_state: {
            stability: result.state.stability,
            difficulty: result.state.difficulty * 10.0, // Adaptive D is [0,1], display uses [0,10]
        },
        difficulty: result.state.difficulty * 10.0,
        algorithm_state: JSON.stringify(result.state),
        algorithm_type: algorithmType || 'adaptive',
    });
}

const BROWSER_ARENA_LABELS = ARENA_MODEL_LABEL_ORDER;

async function loadBrowserPrecisionCollection(): Promise<PrecisionCollectionState> {
    const canonical = await db.getSyncState('precision_collection_state');
    if (canonical) {
        return parsePrecisionCollectionState(canonical);
    }
    const legacyKey = "sm20_collection_state";
    return parsePrecisionCollectionState(await db.getSyncState(legacyKey));
}

async function browserArenaHash(value: unknown): Promise<string> {
    const text = JSON.stringify(value);
    if (typeof crypto !== 'undefined' && crypto.subtle) {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    }
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return `fallback-${(hash >>> 0).toString(16)}`;
}

async function browserArenaRevisions(
    item: db.LearningItem,
    collection: PrecisionCollectionState,
): Promise<{ itemRevision: string; arenaRevision: string }> {
    const [itemRevision, arenaRevision] = await Promise.all([
        browserArenaHash({
            id: item.id,
            interval: item.interval,
            ease_factor: item.ease_factor,
            due_date: item.due_date,
            last_review_date: item.last_review_date,
            review_count: item.review_count,
            lapses: item.lapses,
            state: item.state,
            memory_state: item.memory_state,
            algorithm_state: item.algorithm_state,
        }),
        browserArenaHash(collection),
    ]);
    return { itemRevision, arenaRevision };
}

async function buildBrowserArenaPreview(
    item: db.LearningItem,
    elapsedDays: number,
    loadedCollection?: PrecisionCollectionState,
): Promise<ArenaPreviewSet> {
    const now = new Date();
    const collection = loadedCollection ?? await loadBrowserPrecisionCollection();
    const results = precisionPreviewGradeResults(
        parsePrecisionState(item.algorithm_state),
        elapsedDays,
        false,
        collection,
        currentDayFromCe(now),
    );
    const { itemRevision, arenaRevision } = await browserArenaRevisions(item, collection);
    return {
        schema_version: 1,
        preview_id: uuidv4(),
        item_revision: itemRevision,
        arena_revision: arenaRevision,
        generated_at: now.toISOString(),
        model_order: [...ARENA_MODEL_ORDER],
        grades: results.map((result, grade) => {
            const candidates = ARENA_MODEL_ORDER.map((modelId, index) => {
                const intervalDays = result.model_intervals[index];
                return {
                    model_id: modelId,
                    label: BROWSER_ARENA_LABELS[index],
                    interval_days: intervalDays,
                    due_at: new Date(now.getTime() + intervalDays * 86_400_000).toISOString(),
                    weight_percent: collection.arena.weights[index],
                    personalized: index === 3
                        ? collection.m4_params?.length === 35
                        : index === 4 ? Boolean(collection.fsrs_params?.length) : false,
                };
            });
            const intervals = [result.interval_days, ...candidates.map((candidate) => candidate.interval_days)];
            return {
                grade: grade as 0 | 1 | 2 | 3 | 4 | 5,
                recommendation: {
                    interval_days: result.interval_days,
                    due_at: new Date(now.getTime() + result.interval_days * 86_400_000).toISOString(),
                },
                candidates,
                range: { min_days: Math.min(...intervals), max_days: Math.max(...intervals) },
                custom_bounds: { min_days: 1 / 1_440, max_days: STABILITY_MAX },
            };
        }),
    };
}

async function applyPrecisionReviewBrowser(
    item: db.LearningItem,
    rating: number,
    algorithmType?: string,
    pureM4?: boolean,
    nativeGrade?: number,
    chosenInterval?: number,
    persist = true,
    loadedCollection?: PrecisionCollectionState,
): Promise<db.LearningItem> {
    const state = parsePrecisionState(item.algorithm_state);
    const now = new Date();

    let elapsedDays = 0;
    if (item.last_review_date) {
        elapsedDays = (now.getTime() - new Date(item.last_review_date).getTime()) / (86400 * 1000);
    }

    const collection = loadedCollection ?? await loadBrowserPrecisionCollection();
    const result = precisionReview(
        state,
        rating,
        elapsedDays,
        undefined,
        undefined,
        pureM4,
        nativeGrade,
        chosenInterval != null,
        {
            collection,
            today: currentDayFromCe(now),
            commit: true,
        },
    );
    if (chosenInterval != null) {
        const roundedDays = Math.max(1, Math.round(chosenInterval));
        result.interval_days = chosenInterval;
        result.state.interval = chosenInterval;
        if (result.state.m1_state) result.state.m1_state.previous_interval = roundedDays;
        if (result.state.m1_history) result.state.m1_history.stability = chosenInterval;
        if (result.state.m2_state) result.state.m2_state.previous_interval = roundedDays;
        if (result.state.m3_state) result.state.m3_state.previous_interval = roundedDays;
    }
    const intervalMs = result.interval_days * 86400 * 1000;
    const nextDue = new Date(now.getTime() + intervalMs);
    const effectiveGrade = nativeGrade ?? (rating === 1 ? 0 : rating === 2 ? 3 : rating === 3 ? 4 : 5);
    const failed = effectiveGrade < 3;
    const nextState = failed ? 'relearning'
        : result.interval_days >= 1.0 ? 'review'
        : item.state === 'new' ? 'learning' : item.state;

    const updates: Partial<db.LearningItem> = {
        due_date: nextDue.toISOString(),
        interval: result.interval_days,
        last_review_date: now.toISOString(),
        review_count: (item.review_count || 0) + 1,
        lapses: result.state.lapses,
        state: nextState,
        memory_state: {
            stability: result.state.stability,
            difficulty: result.state.difficulty,
        },
        difficulty: result.state.difficulty * 10.0,
        algorithm_state: JSON.stringify(result.state),
        algorithm_type: algorithmType || 'precision',
    };
    const updated = { ...item, ...updates, id: item.id, date_modified: now.toISOString() };
    if (persist) {
        await db.commitBrowserPrecisionReview(updated, collection);
    }
    return updated;
}

function tokenizeForSimilarity(text: string): Set<string> {
    return new Set(
        text
            .toLowerCase()
            .split(/\s+/)
            .map((token) => token.replace(/[^a-z0-9]/g, ""))
            .filter(Boolean)
    );
}

function jaccardSimilarity(a: string, b: string): number {
    const setA = tokenizeForSimilarity(a);
    const setB = tokenizeForSimilarity(b);
    if (setA.size === 0 || setB.size === 0) return 0;
    const intersection = [...setA].filter((token) => setB.has(token)).length;
    const union = new Set([...setA, ...setB]).size;
    return union === 0 ? 0 : intersection / union;
}

/**
 * Priority-based interval adjustment
 * 
 * Higher priority = shorter interval (review sooner)
 * Lower priority = longer interval (review later)
 * 
 * Priority slider: 0-100 (default 50)
 * - 0-20: Very low priority (1.5x interval)
 * - 21-40: Low priority (1.2x interval)
 * - 41-60: Normal priority (1.0x interval - no change)
 * - 61-80: High priority (0.75x interval)
 * - 81-100: Very high priority (0.5x interval)
 */
function applyPriorityMultiplier(intervalDays: number, prioritySlider: number): number {
    // Default to normal priority if not set
    const priority = prioritySlider ?? 50;
    
    let multiplier: number;
    if (priority <= 20) {
        multiplier = 1.5;
    } else if (priority <= 40) {
        multiplier = 1.2;
    } else if (priority <= 60) {
        multiplier = 1.0;
    } else if (priority <= 80) {
        multiplier = 0.75;
    } else {
        multiplier = 0.5;
    }
    
    return intervalDays * multiplier;
}

/**
 * Bounded interval for "Hard" ratings
 * 
 * Prevents "Hard" from pushing items too far into the future
 * while still respecting the priority
 */
function applyHardRatingBound(intervalDays: number, prioritySlider: number): number {
    // Max interval for "Hard" rating depends on priority
    // High priority items: max 7 days even on "Hard"
    // Normal priority: max 14 days
    // Low priority: max 21 days
    const priority = prioritySlider ?? 50;
    
    let maxInterval: number;
    if (priority >= 80) {
        maxInterval = 7;
    } else if (priority >= 60) {
        maxInterval = 14;
    } else if (priority >= 40) {
        maxInterval = 21;
    } else {
        maxInterval = 30;
    }
    
    return Math.min(intervalDays, maxInterval);
}

function getPriorityLabel(prioritySlider?: number): string {
    const priority = prioritySlider ?? 50;
    if (priority >= 81) return 'Very High';
    if (priority >= 61) return 'High';
    if (priority >= 41) return 'Normal';
    if (priority >= 21) return 'Low';
    return 'Very Low';
}

/**
 * Authoritative 0-100 slider readback for a queue row. Explicit zero survives;
 * a legacy rating fills in only when no slider was ever committed.
 */
function priorityReadback(
    slider?: number | null,
    rating?: number | null,
    explicitlySet?: boolean | number | null,
): number {
    return resolveDisplaySlider({
        prioritySlider: slider ?? undefined,
        priorityRating: rating ?? undefined,
        priorityExplicitlySet: explicitlySet === true || explicitlySet === 1,
    });
}

/** Extract readback: own slider, or the parent's while the rank key matches. */
function extractPriorityReadback(
    extract: { priority_slider?: number | null; priority_score?: number },
    parent?: { priority_slider?: number; priority_rating?: number; priority_score?: number; priority_explicitly_set?: boolean | number } | null,
): number {
    if (extract.priority_slider != null) {
        return Math.max(0, Math.min(100, Math.round(extract.priority_slider)));
    }
    if (parent && Math.abs((extract.priority_score ?? 0) - (parent.priority_score ?? 0)) < 0.001) {
        return priorityReadback(parent.priority_slider, parent.priority_rating, parent.priority_explicitly_set);
    }
    return 50;
}

interface BrowserQueueRow extends Record<string, unknown> {
    id: string;
    item_type: string;
    priority_display_slider: number;
    due_date?: string | null;
}

function orderBrowserQueue(rows: BrowserQueueRow[], mode: unknown): BrowserQueueRow[] {
    if (mode !== "strict_manual") return rows;
    const key = (row: BrowserQueueRow) => ({
        id: row.id,
        itemType: row.item_type,
        priority: row.priority_display_slider,
        dueDate: row.due_date,
    });
    return rows.sort((left, right) => compareManualQueueOrder(key(left), key(right)));
}

/** Build browser video-extract queue rows with the canonical candidate policy. */
async function browserVideoQueueItems(collectionId?: string): Promise<BrowserQueueRow[]> {
    const candidates = await listBrowserVideoExtractCandidates(undefined, new Date(), collectionId);
    if (candidates.length === 0) return [];
    const priorities = new Map(
        (await db.getQueueExternalPriorities())
            .filter((entry) => entry.kind === 'video-extract')
            .map((entry) => [entry.itemId, entry.slider]),
    );
    const rows: BrowserQueueRow[] = [];
    for (const extract of candidates) {
        const doc = await db.getDocument(extract.document_id);
        if (!doc) continue;
        const explicit = priorities.get(extract.id);
        const display = explicit ?? priorityReadback(doc.priority_slider, doc.priority_rating, doc.priority_explicitly_set);
        rows.push({
            id: extract.id,
            document_id: extract.document_id,
            document_title: `${doc.title || 'Unknown Video'} - ${extract.title}`,
            document_file_type: doc.file_type,
            extract_id: null,
            learning_item_id: null,
            item_type: 'video-extract',
            entity_id: extract.id,
            entity_title: extract.title,
            start_time: extract.start_time,
            end_time: extract.end_time,
            priority_slider: explicit ?? null,
            priority_display_slider: display,
            priority_explicitly_set: explicit != null,
            priority_score: undefined,
            priority: 50,
            due_date: extract.next_review_date,
            estimated_time: Math.max(1, Math.min(10, Math.ceil((extract.end_time - extract.start_time) / 60))),
            tags: extract.tags || [],
            category: doc.category,
            progress: 0,
            reps: extract.review_count,
            stability: extract.memory_state?.stability,
            difficulty: extract.memory_state?.difficulty,
            is_new_item: extract.review_count === 0,
        });
    }
    return rows;
}

type BrowserCardVersionEntry = {
    version_id: string;
    item_id: string;
    timestamp: string;
    reason?: string;
    question: string;
    answer?: string;
    cloze_text?: string;
    cloze_ranges?: [number, number][];
    tags?: string[];
};

const CARD_VERSION_STORAGE_KEY = "plethora_browser_card_versions";
const AUTOMATION_KEY_STORAGE = "plethora_browser_automation_api_key";
const BROWSER_SYNC_CONFIG_STORAGE = "plethora_browser_sync_config";
const PREREQ_STORAGE_KEY = "plethora_browser_prerequisites";
const DAILY_NOTE_LINKS_KEY = "plethora_browser_daily_notes";

function readBrowserCardVersions(): Record<string, BrowserCardVersionEntry[]> {
    try {
        return JSON.parse(localStorage.getItem(CARD_VERSION_STORAGE_KEY) || "{}");
    } catch {
        return {};
    }
}

function writeBrowserCardVersions(data: Record<string, BrowserCardVersionEntry[]>): void {
    localStorage.setItem(CARD_VERSION_STORAGE_KEY, JSON.stringify(data));
}

function getOrCreateAutomationApiKey(): string {
    const existing = localStorage.getItem(AUTOMATION_KEY_STORAGE);
    if (existing) return existing;
    const generated = `inc_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    localStorage.setItem(AUTOMATION_KEY_STORAGE, generated);
    return generated;
}

function readPrerequisites(): Record<string, string[]> {
    try {
        return JSON.parse(localStorage.getItem(PREREQ_STORAGE_KEY) || "{}");
    } catch {
        return {};
    }
}

function writePrerequisites(data: Record<string, string[]>): void {
    localStorage.setItem(PREREQ_STORAGE_KEY, JSON.stringify(data));
}

function appendDailyNoteLink(entry: Record<string, unknown>): void {
    const day = new Date().toISOString().slice(0, 10);
    const all = (() => {
        try {
            return JSON.parse(localStorage.getItem(DAILY_NOTE_LINKS_KEY) || "{}");
        } catch {
            return {};
        }
    })() as Record<string, Array<Record<string, unknown>>>;
    all[day] = [...(all[day] || []), { ...entry, timestamp: new Date().toISOString() }];
    localStorage.setItem(DAILY_NOTE_LINKS_KEY, JSON.stringify(all));
}

function readBrowserSyncConfig(): { host: string; port: number; autoStart: boolean; apiKey?: string } {
    try {
        const parsed = JSON.parse(localStorage.getItem(BROWSER_SYNC_CONFIG_STORAGE) || "{}");
        return {
            host: parsed.host || "127.0.0.1",
            port: Number(parsed.port || 8766),
            autoStart: Boolean(parsed.autoStart),
            apiKey: parsed.apiKey || getOrCreateAutomationApiKey(),
        };
    } catch {
        return {
            host: "127.0.0.1",
            port: 8766,
            autoStart: false,
            apiKey: getOrCreateAutomationApiKey(),
        };
    }
}

const LANGUAGE_PROFILES_STORAGE_KEY = 'plethora-language-profiles-v1';
type BrowserLanguageProfileData = {
    profiles: LanguageProfile[];
    associations: LanguageProfileAssociation[];
    activeProfileIds: Record<string, string | null>;
};

function emptyBrowserLanguageProfileData(): BrowserLanguageProfileData {
    return { profiles: [], associations: [], activeProfileIds: {} };
}

function readBrowserLanguageProfileData(): BrowserLanguageProfileData {
    try {
        const raw = localStorage.getItem(LANGUAGE_PROFILES_STORAGE_KEY);
        if (!raw) return emptyBrowserLanguageProfileData();
        const parsed = JSON.parse(raw) as Partial<BrowserLanguageProfileData>;
        const legacyActiveProfileId = typeof (parsed as { activeProfileId?: unknown }).activeProfileId === 'string'
            ? (parsed as { activeProfileId: string }).activeProfileId
            : null;
        const activeProfileIds = parsed.activeProfileIds && typeof parsed.activeProfileIds === 'object'
            ? Object.fromEntries(Object.entries(parsed.activeProfileIds).filter(([, value]) => value === null || typeof value === 'string'))
            : {};
        if (legacyActiveProfileId && !activeProfileIds['local\u0000default']) activeProfileIds['local\u0000default'] = legacyActiveProfileId;
        return {
            profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
            associations: Array.isArray(parsed.associations) ? parsed.associations : [],
            activeProfileIds,
        };
    } catch {
        return emptyBrowserLanguageProfileData();
    }
}

function writeBrowserLanguageProfileData(data: BrowserLanguageProfileData): void {
    try { localStorage.setItem(LANGUAGE_PROFILES_STORAGE_KEY, JSON.stringify(data)); } catch { /* offline/private mode */ }
}

function browserScope(args: Record<string, unknown>) {
    return {
        accountId: typeof args.accountId === 'string' && args.accountId ? args.accountId : DEFAULT_LANGUAGE_PROFILE_SCOPE.accountId,
        workspaceId: typeof args.workspaceId === 'string' && args.workspaceId ? args.workspaceId : DEFAULT_LANGUAGE_PROFILE_SCOPE.workspaceId,
    };
}

function browserScopeKey(scope: { accountId: string; workspaceId: string }): string {
    return `${scope.accountId}\u0000${scope.workspaceId}`;
}

function scopedBrowserProfiles(data: BrowserLanguageProfileData, args: Record<string, unknown>) {
    const scope = browserScope(args);
    return {
        scope,
        profiles: data.profiles.filter((p) => p.accountId === scope.accountId && p.workspaceId === scope.workspaceId && p.lifecycle !== 'deleted'),
        associations: data.associations.filter((a) => a.accountId === scope.accountId && a.workspaceId === scope.workspaceId),
    };
}

function browserEvidence(value: unknown): DetectionEvidence | undefined {
    if (!value || typeof value !== 'object') return undefined;
    const evidence = value as DetectionEvidence;
    return typeof evidence.language === 'string' ? evidence : undefined;
}

const LANGUAGE_LEXICON_STORAGE_KEY = 'plethora-language-lexicon-v1';
type BrowserLexiconData = {
    entries: LanguageLexicalEntry[];
    occurrences: LanguageOccurrence[];
    lookups: LanguageLookupEvent[];
};

function readBrowserLexiconData(): BrowserLexiconData {
    try {
        const parsed = JSON.parse(localStorage.getItem(LANGUAGE_LEXICON_STORAGE_KEY) || '{}') as Partial<BrowserLexiconData>;
        return {
            entries: Array.isArray(parsed.entries) ? parsed.entries : [],
            occurrences: Array.isArray(parsed.occurrences) ? parsed.occurrences : [],
            lookups: Array.isArray(parsed.lookups) ? parsed.lookups : [],
        };
    } catch {
        return { entries: [], occurrences: [], lookups: [] };
    }
}

function writeBrowserLexiconData(data: BrowserLexiconData): void {
    try { localStorage.setItem(LANGUAGE_LEXICON_STORAGE_KEY, JSON.stringify(data)); } catch { /* private/offline mode */ }
}

function browserLexiconPage<T>(items: T[], offset: number, limit: number): LexiconPage<T> {
    const boundedOffset = Math.max(0, offset || 0);
    const boundedLimit = Math.min(100, Math.max(1, limit || 50));
    return { items: items.slice(boundedOffset, boundedOffset + boundedLimit), offset: boundedOffset, limit: boundedLimit, total: items.length, hasMore: boundedOffset + boundedLimit < items.length };
}

function browserLexicalEntry(data: BrowserLexiconData, input: EncounterInput | LookupInput, now: number): LanguageLexicalEntry {
    const profileId = 'profileId' in input && typeof input.profileId === 'string' ? input.profileId : '';
    const languageTag = input.languageTag || 'und';
    const normalized = input.surface.trim().toLowerCase();
    let entry = data.entries.find((value) => value.profileId === profileId && value.languageTag === languageTag && value.normalizedForm === normalized);
    if (!entry) {
        entry = {
            id: uuidv4(), profileId, languageTag, objectKind: 'token', lexicalKey: normalized,
            normalizedForm: normalized, canonicalForm: input.surface.trim(), meanings: [], translations: [],
            reviewRelationships: {}, encounterCount: 0, documentCount: 0, lookupCount: 0,
            activeEvidenceCount: 0, passiveEvidenceCount: 0, ignored: false, properNoun: false,
            createdAt: now, updatedAt: now, version: 1,
        };
        data.entries.push(entry);
    }
    entry.updatedAt = now;
    entry.version += 1;
    return entry;
}

const LANGUAGE_KNOWLEDGE_STORAGE_KEY = 'plethora-language-knowledge-v1';
type BrowserKnowledgeData = {
    snapshots: LanguageKnowledgeStateSnapshot[];
    history: LanguageKnowledgeStateHistory[];
    evidence: LanguageKnowledgeEvidenceEvent[];
    links: LanguageMemorizationLink[];
};

function readBrowserKnowledgeData(): BrowserKnowledgeData {
    try {
        const parsed = JSON.parse(localStorage.getItem(LANGUAGE_KNOWLEDGE_STORAGE_KEY) || '{}') as Partial<BrowserKnowledgeData>;
        return { snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots : [], history: Array.isArray(parsed.history) ? parsed.history : [], evidence: Array.isArray(parsed.evidence) ? parsed.evidence : [], links: Array.isArray(parsed.links) ? parsed.links : [] };
    } catch { return { snapshots: [], history: [], evidence: [], links: [] }; }
}

function writeBrowserKnowledgeData(data: BrowserKnowledgeData): void {
    try { localStorage.setItem(LANGUAGE_KNOWLEDGE_STORAGE_KEY, JSON.stringify(data)); } catch { /* private/offline mode */ }
}

function browserKnowledgeSnapshot(data: BrowserKnowledgeData, profileId: string, entryId: string, now = Math.floor(Date.now() / 1000)): LanguageKnowledgeStateSnapshot {
    let snapshot = data.snapshots.find((value) => value.profileId === profileId && value.lexicalEntryId === entryId);
    if (!snapshot) {
        snapshot = { profileId, lexicalEntryId: entryId, state: 'new', manualOverride: false, passiveEvidence: 0, activeEvidence: 0, updatedAt: now, version: 0 };
        data.snapshots.push(snapshot);
    }
    return snapshot;
}

/**
 * Command handlers mapping - mirrors Tauri commands
 */
function toUnixSeconds(value: unknown): number | null {
    const timestampMs = new Date(String(value ?? '')).getTime();
    return Number.isFinite(timestampMs) ? Math.floor(timestampMs / 1000) : null;
}

const browserPlaylistSettings = {
    id: 'default',
    enabled: true,
    default_intersperse_interval: 5,
    default_priority: 5,
    max_consecutive_playlist_videos: 1,
    prefer_new_videos: false,
    created_at: new Date().toISOString(),
    modified_at: new Date().toISOString(),
};

const browserPlaylistSubscriptions = new Map<string, any>();

function effectiveQueueReadingDate(
    doc: { next_reading_date?: string },
    migrated?: { release: number | null },
) {
    if (!migrated) return doc.next_reading_date;
    return migrated.release === null ? undefined : new Date(migrated.release).toISOString();
}

const commandHandlers: Record<string, CommandHandler> = {
    get_video_extract_lifecycle: async (args) => browserVideoExtractCommand('get_video_extract_lifecycle', args),
    get_video_extracts: async (args) => browserVideoExtractCommand('get_video_extracts', args),
    get_all_video_extracts: async (args) => browserVideoExtractCommand('get_all_video_extracts', args),
    get_video_extract_review_candidates: async (args) => browserVideoExtractCommand('get_video_extract_review_candidates', args),
    get_video_extract: async (args) => browserVideoExtractCommand('get_video_extract', args),
    create_video_extract: async (args) => browserVideoExtractCommand('create_video_extract', args),
    set_video_extract_queue_membership: async (args) => browserVideoExtractCommand('set_video_extract_queue_membership', args),
    postpone_video_extract: async (args) => browserVideoExtractCommand('postpone_video_extract', args),
    update_video_extract: async (args) => browserVideoExtractCommand('update_video_extract', args),
    delete_video_extract: async (args) => browserVideoExtractCommand('delete_video_extract', args),
    mark_video_extract_seen: async (args) => browserVideoExtractCommand('mark_video_extract_seen', args),
    rate_video_extract: async (args) => browserVideoExtractCommand('rate_video_extract', args),
    claim_audio_owner: async (args) => claimBrowserAudioOwner(args.profileKey as string, args.ownerEpoch as string, args.previousOwnerEpoch as string | undefined),
    commit_audio_checkpoint: async (args) => commitBrowserAudioCheckpoint(args.checkpoint as AudioCheckpoint),
    get_audio_checkpoint: async (args) => getBrowserAudioCheckpoint(args.sourceKey as AudioSourceKey),
    get_audio_session: async (args) => getBrowserAudioSession(args.profileKey as string),
    save_audio_session: async (args) => saveBrowserAudioSession(args.profileKey as string, args.ownerEpoch as string, args.session as SavedAudioSession),
    get_auto_postpone_candidates: async (args) => {
        const collectionId = String(args.collectionId ?? 'default');
        const rawWindowStart = String(args.windowStart ?? '');
        const rawWindowEnd = String(args.windowEnd ?? '');
        const windowStart = localScheduleKey(rawWindowStart) ?? rawWindowStart;
        const windowEnd = localScheduleKey(rawWindowEnd) ?? rawWindowEnd;
        const strictManual = args.strictManual === true;
        const [documents, extracts, learningItems, videos] = await Promise.all([
            db.getDocuments(), db.getAllExtracts(), db.getAllLearningItems(),
            strictManual ? db.getBrowserAutoPostponeVideos() : [],
        ]);
        const scopedVideos = strictManual ? db.scopedAutoPostponeVideos(collectionId, documents, videos) : [];
        const documentById = new Map(documents.map((document) => [document.id, document]));
        const inCandidateWindow = (value?: string) => {
            if (!value) return false;
            const key = localScheduleKey(value);
            return key === null || key < windowEnd;
        };
        const candidates = [
            ...scopedVideos.filter((video) => inCandidateWindow(video.next_review_date)).map((video) => ({
                id: video.id,
                entityType: 'video-extract',
                dueDate: video.next_review_date ?? null,
                lastReviewDate: video.last_review_date ?? null,
                interval: 0,
                priorityScore: null,
                manualPriority: null,
                stability: null,
                difficulty: null,
                reviewCount: video.review_count,
                lapses: 0,
                isSuspended: false,
                isArchived: false,
                isDismissed: false,
                isInactive: false,
            })),
            ...learningItems
                .filter((item) => isInBrowserCollection(item, collectionId) && inCandidateWindow(item.due_date))
                .map((item) => {
                    const parent = item.document_id ? documentById.get(item.document_id) : undefined;
                    return {
                        id: item.id,
                        entityType: 'learning-item',
                        dueDate: item.due_date ?? null,
                        lastReviewDate: item.last_review_date ?? null,
                        interval: item.interval ?? null,
                        priorityScore: 50,
                        manualPriority: priorityReadback(item.priority_slider, undefined, item.priority_explicitly_set),
                        stability: item.memory_state?.stability ?? null,
                        difficulty: item.memory_state?.difficulty ?? item.difficulty ?? null,
                        reviewCount: item.review_count ?? 0,
                        lapses: item.lapses ?? 0,
                        isSuspended: !!item.is_suspended,
                        isArchived: !!parent?.is_archived,
                        isDismissed: !!parent?.is_dismissed,
                        isInactive: !!(item.document_id && (!parent || !isInBrowserCollection(parent, collectionId))),
                    };
                }),
            ...documents
                .filter((document) => isInBrowserCollection(document, collectionId) && inCandidateWindow(document.next_reading_date))
                .map((document) => ({
                    id: document.id,
                    entityType: 'document',
                    dueDate: document.next_reading_date ?? null,
                    lastReviewDate: document.date_last_reviewed ?? null,
                    interval: 0,
                    priorityScore: document.priority_score ?? 50,
                    manualPriority: priorityReadback(document.priority_slider, document.priority_rating, document.priority_explicitly_set),
                    stability: document.stability ?? null,
                    difficulty: document.difficulty ?? null,
                    reviewCount: document.reps ?? document.reading_count ?? 0,
                    lapses: 0,
                    isSuspended: false,
                    isArchived: !!document.is_archived,
                    isDismissed: !!document.is_dismissed,
                    isInactive: false,
                })),
            ...extracts
                .filter((extract) => isInBrowserCollection(extract, collectionId) && inCandidateWindow(extract.next_review_date))
                .map((extract) => {
                    const parent = documentById.get(extract.document_id);
                    return {
                        id: extract.id,
                        entityType: 'extract',
                        dueDate: extract.next_review_date ?? null,
                        lastReviewDate: extract.last_review_date ?? null,
                        interval: 0,
                        priorityScore: 50,
                        manualPriority: extractPriorityReadback(extract, parent),
                        stability: extract.memory_state?.stability ?? null,
                        difficulty: extract.memory_state?.difficulty ?? null,
                        reviewCount: extract.review_count ?? 0,
                        lapses: 0,
                        isSuspended: false,
                        isArchived: !!parent?.is_archived,
                        isDismissed: !!extract.is_dismissed || !!parent?.is_dismissed,
                        isInactive: !parent || !isInBrowserCollection(parent, collectionId),
                    };
                }),
        ];
        const scheduledDates = [
            ...scopedVideos.map((video) => video.next_review_date),
            ...learningItems
                .filter((item) => {
                    if (!isInBrowserCollection(item, collectionId) || item.is_suspended) return false;
                    const parent = item.document_id ? documentById.get(item.document_id) : undefined;
                    return !item.document_id || !!parent && isInBrowserCollection(parent, collectionId) && !parent.is_archived && !parent.is_dismissed;
                })
                .map((item) => item.due_date),
            ...documents
                .filter((document) => isInBrowserCollection(document, collectionId) && !document.is_archived && !document.is_dismissed)
                .map((document) => document.next_reading_date),
            ...extracts
                .filter((extract) => {
                    const parent = documentById.get(extract.document_id);
                    return !extract.is_dismissed && isInBrowserCollection(extract, collectionId) && !!parent && isInBrowserCollection(parent, collectionId) && !parent.is_archived && !parent.is_dismissed;
                })
                .map((extract) => extract.next_review_date),
        ].filter((value): value is string => {
            if (!value) return false;
            const key = localScheduleKey(value);
            return key !== null && key >= windowStart && key < windowEnd;
        });
        return {
            candidates,
            scheduledDates,
            ...(strictManual && {
                strictPolicy: { dailyCapacity: 50, protectedPriority: 70 },
                revision: db.browserAutoPostponeRevision(collectionId, documents, extracts, learningItems, videos),
            }),
        };
    },
    apply_auto_postpone_plan: async (args) => {
        const plan = (args.plan ?? []) as db.BrowserAutoPostponePlanItem[];
        const collectionId = String(args.collectionId ?? 'default');
        const strictCheck = args.strictCheck as { revision: string } | undefined;
        const outcomes = strictCheck
            ? await db.applyBrowserAutoPostponePlan(plan, collectionId, strictCheck.revision)
            : await db.applyBrowserAutoPostponePlan(plan, collectionId);
        return { outcomes };
    },
    get_language_knowledge_state: async (args) => {
        const data = readBrowserKnowledgeData();
        const snapshot = browserKnowledgeSnapshot(data, String(args.profileId || ''), String(args.entryId || ''));
        writeBrowserKnowledgeData(data);
        return snapshot;
    },
    resolve_language_knowledge_state: async (args) => {
        const lexicon = readBrowserLexiconData();
        const knowledge = readBrowserKnowledgeData();
        const profileId = String(args.profileId || '');
        const normalized = String(args.surface || '').trim().toLowerCase();
        const exact = lexicon.entries.find((entry) => entry.profileId === profileId && entry.normalizedForm === normalized);
        const exactOverride = exact && knowledge.snapshots.find((snapshot) => snapshot.profileId === profileId && snapshot.lexicalEntryId === exact.id && snapshot.manualOverride);
        const occurrence = lexicon.occurrences.find((item) => item.profileId === profileId && item.normalized === normalized);
        const entryId = exactOverride?.lexicalEntryId || occurrence?.lexicalEntryId || exact?.id;
        return entryId ? browserKnowledgeSnapshot(knowledge, profileId, entryId) : null;
    },
    set_language_knowledge_state: async (args) => {
        const data = readBrowserKnowledgeData();
        const change = (args.change || {}) as LanguageKnowledgeStateChange;
        const now = Math.floor(Date.now() / 1000);
        const snapshot = browserKnowledgeSnapshot(data, change.profileId, change.entryId, now);
        if (snapshot.manualOverride && change.source === 'encounter') return snapshot;
        const previous = snapshot.state;
        snapshot.state = change.state;
        snapshot.manualOverride = change.source === 'manual' || change.source === 'import' || change.source === 'undo';
        snapshot.overrideActor = change.actorId;
        snapshot.overrideSource = change.source;
        snapshot.updatedAt = now;
        snapshot.version += 1;
        if (previous !== snapshot.state) data.history.unshift({ id: uuidv4(), profileId: change.profileId, lexicalEntryId: change.entryId, previousState: previous, newState: snapshot.state, source: change.source || 'manual', actorId: change.actorId, operationId: change.operationId || uuidv4(), changedAt: now });
        writeBrowserKnowledgeData(data);
        return snapshot;
    },
    set_language_knowledge_states_batch: async (args) => {
        const changes = (Array.isArray(args.changes) ? args.changes : []) as LanguageKnowledgeStateChange[];
        const snapshots: LanguageKnowledgeStateSnapshot[] = [];
        for (const change of changes) snapshots.push(await commandHandlers.set_language_knowledge_state({ change: { source: 'manual', ...change } }) as LanguageKnowledgeStateSnapshot);
        return snapshots;
    },
    record_language_knowledge_evidence: async (args) => {
        const data = readBrowserKnowledgeData();
        const input = (args.input || {}) as LanguageKnowledgeEvidenceInput;
        const occurredAt = input.occurredAt || Math.floor(Date.now() / 1000);
        const snapshot = browserKnowledgeSnapshot(data, input.profileId, input.entryId, occurredAt);
        if (input.kind === 'production') snapshot.activeEvidence += 1; else snapshot.passiveEvidence += 1;
        snapshot.lastEvidenceAt = occurredAt;
        snapshot.updatedAt = occurredAt;
        const event: LanguageKnowledgeEvidenceEvent = { id: uuidv4(), profileId: input.profileId, lexicalEntryId: input.entryId, kind: input.kind, confidence: input.confidence, sourceId: input.sourceId, metadata: input.metadata || {}, occurredAt };
        data.evidence.unshift(event);
        writeBrowserKnowledgeData(data);
        return event;
    },
    list_language_knowledge_history: async (args) => {
        const data = readBrowserKnowledgeData();
        const values = data.history.filter((item) => item.profileId === args.profileId && (!args.entryId || item.lexicalEntryId === args.entryId));
        return browserLexiconPage(values, Number(args.offset) || 0, Number(args.limit) || 50);
    },
    undo_language_knowledge_change: async (args) => {
        const data = readBrowserKnowledgeData();
        const history = data.history.find((item) => item.profileId === args.profileId && item.id === args.historyId && !item.revertedAt);
        if (!history) throw new Error(`State history ${String(args.historyId)}`);
        const snapshot = await commandHandlers.set_language_knowledge_state({ change: { profileId: history.profileId, entryId: history.lexicalEntryId, state: history.previousState, source: 'undo' } }) as LanguageKnowledgeStateSnapshot;
        history.revertedAt = Math.floor(Date.now() / 1000);
        writeBrowserKnowledgeData(data);
        return snapshot;
    },
    create_language_memorization_link: async (args) => {
        const data = readBrowserKnowledgeData();
        const input = (args.input || {}) as LanguageMemorizationLinkInput;
        const link: LanguageMemorizationLink = { id: uuidv4(), profileId: input.profileId, lexicalEntryId: input.entryId, learningItemId: input.learningItemId, relation: input.relation || 'explicit', actorId: input.actorId, createdAt: Math.floor(Date.now() / 1000) };
        data.links = [link, ...data.links.filter((value) => !(value.profileId === link.profileId && value.lexicalEntryId === link.lexicalEntryId && value.learningItemId === link.learningItemId))];
        writeBrowserKnowledgeData(data);
        return link;
    },
    preview_language_known_word_import: async (args) => {
        const data = readBrowserLexiconData();
        const records = (Array.isArray(args.records) ? args.records : []) as KnownWordImportRecord[];
        const seen = new Set<string>();
        const matchedEntryIds: string[] = []; const newWords: string[] = []; const duplicates: string[] = [];
        for (const record of records) {
            const normalized = record.word.trim().toLowerCase();
            if (!seen.add(normalized)) { duplicates.push(record.word); continue; }
            const found = data.entries.find((entry) => entry.profileId === args.profileId && entry.normalizedForm === normalized && (!record.languageTag || entry.languageTag === record.languageTag));
            if (found) matchedEntryIds.push(found.id); else newWords.push(record.word);
        }
        return { matchedEntryIds, newWords, duplicates } satisfies KnownWordImportPreview;
    },
    import_language_known_words: async (args) => {
        const records = (Array.isArray(args.records) ? args.records : []) as KnownWordImportRecord[];
        const lexicon = readBrowserLexiconData();
        const knowledge = readBrowserKnowledgeData();
        for (const record of records) {
            const normalized = record.word.trim().toLowerCase();
            const entry = lexicon.entries.find((value) => value.profileId === args.profileId && value.normalizedForm === normalized && (!record.languageTag || value.languageTag === record.languageTag)) || browserLexicalEntry(lexicon, { profileId: String(args.profileId), languageTag: record.languageTag || 'und', surface: record.word }, Math.floor(Date.now() / 1000));
            const snapshot = browserKnowledgeSnapshot(knowledge, String(args.profileId), entry.id);
            snapshot.state = record.state; snapshot.manualOverride = true; snapshot.overrideSource = 'import'; snapshot.updatedAt = Math.floor(Date.now() / 1000); snapshot.version += 1;
        }
        writeBrowserLexiconData(lexicon); writeBrowserKnowledgeData(knowledge);
        return commandHandlers.export_language_knowledge(args);
    },
    export_language_knowledge: async (args) => {
        const data = readBrowserKnowledgeData();
        return { schemaVersion: 1, profileId: String(args.profileId || ''), exportedAt: Math.floor(Date.now() / 1000), states: data.snapshots.filter((value) => value.profileId === args.profileId), history: data.history.filter((value) => value.profileId === args.profileId), evidence: data.evidence.filter((value) => value.profileId === args.profileId), memorizationLinks: data.links.filter((value) => value.profileId === args.profileId) } satisfies LanguageKnowledgeExport;
    },
    // Browser lexicon storage is a bounded compatibility implementation. It
    // uses a separate namespace from the legacy lookup store and never writes
    // Queue or learning-item data.
    get_language_lexical_entry: async (args) => {
        const data = readBrowserLexiconData();
        return data.entries.find((entry) => entry.profileId === args.profileId && entry.id === args.entryId) || null;
    },
    list_language_lexical_entries: async (args) => {
        const data = readBrowserLexiconData();
        const entries = data.entries
            .filter((entry) => entry.profileId === args.profileId && (!args.languageTag || entry.languageTag === args.languageTag))
            .sort((a, b) => b.updatedAt - a.updatedAt);
        return browserLexiconPage(entries, Number(args.offset) || 0, Number(args.limit) || 50);
    },
    upsert_language_lexical_entry: async (args) => {
        const data = readBrowserLexiconData();
        const input = (args.input || {}) as Record<string, any>;
        const now = Math.floor(Date.now() / 1000);
        let entry = data.entries.find((value) => value.profileId === input.profileId && value.languageTag === input.languageTag && value.normalizedForm === String(input.normalizedForm || '').trim().toLowerCase());
        if (!entry) {
            entry = {
                id: String(input.id || uuidv4()), profileId: String(input.profileId), languageTag: String(input.languageTag || 'und'),
                objectKind: input.objectKind || 'token', lexicalKey: String(input.lemma || input.normalizedForm || '').trim().toLowerCase(),
                normalizedForm: String(input.normalizedForm || '').trim().toLowerCase(), canonicalForm: String(input.canonicalForm || input.lemma || input.normalizedForm || ''),
                lemma: input.lemma, meanings: input.meanings || [], translations: input.translations || [], partOfSpeech: input.partOfSpeech,
                pronunciation: input.pronunciation, providerId: input.providerId, providerVersion: input.providerVersion,
                processorId: input.processorId, processorVersion: input.processorVersion, identityConfidence: input.identityConfidence,
                reviewRelationships: {}, encounterCount: 0, documentCount: 0, lookupCount: 0, activeEvidenceCount: 0, passiveEvidenceCount: 0,
                ignored: false, properNoun: false, createdAt: now, updatedAt: now, version: 1,
            } satisfies LanguageLexicalEntry;
            data.entries.push(entry);
        } else {
            Object.assign(entry, input, { updatedAt: now, version: entry.version + 1 });
        }
        writeBrowserLexiconData(data);
        return entry;
    },
    record_language_encounter: async (args) => {
        const result = await commandHandlers.record_language_encounter_batch({ inputs: [args.input] });
        return (result as EncounterBatchResult).entries[0] || null;
    },
    record_language_encounter_batch: async (args) => {
        const data = readBrowserLexiconData();
        const inputs = (Array.isArray(args.inputs) ? args.inputs : []) as EncounterInput[];
        const entries: LanguageLexicalEntry[] = [];
        let accepted = 0;
        let coalesced = 0;
        const now = Math.floor(Date.now() / 1000);
        for (const input of inputs) {
            const entry = browserLexicalEntry(data, input, now);
            const normalized = String(input.normalized || input.surface).trim().toLowerCase();
            const occurrenceKey = input.id || [input.profileId, input.documentId || input.mediaId || '', input.sentenceId || '', input.tokenId || '', normalized, input.contextReference || ''].join('|');
            const previous = data.occurrences.find((occurrence) => occurrence.profileId === input.profileId && occurrence.occurrenceKey === occurrenceKey);
            if (previous) {
                previous.repeatCount += 1;
                previous.lastEncounteredAt = input.encounteredAt || now;
                previous.wasLookup ||= Boolean(input.wasLookup);
                previous.wasInteracted ||= Boolean(input.wasInteracted);
                coalesced += 1;
            } else {
                data.occurrences.push({
                    id: input.id || uuidv4(), profileId: input.profileId, lexicalEntryId: entry.id, languageTag: input.languageTag,
                    surface: input.surface, normalized, sourceType: input.sourceType || input.sourceAnchor?.sourceType || 'text',
                    documentId: input.documentId || input.sourceAnchor?.documentId, mediaId: input.mediaId || input.sourceAnchor?.mediaId,
                    sourceId: input.sourceId || input.sourceAnchor?.sourceId, sentenceId: input.sentenceId, tokenId: input.tokenId,
                    contentFingerprint: input.contentFingerprint, sourceAnchor: input.sourceAnchor, contextReference: input.contextReference,
                    contextHash: input.contextHash, contextText: input.contextText?.slice(0, 512), encounteredAt: input.encounteredAt || now,
                    lastEncounteredAt: input.encounteredAt || now, repeatCount: 1, audioStartMs: input.audioStartMs, audioEndMs: input.audioEndMs,
                    wasLookup: Boolean(input.wasLookup), wasInteracted: Boolean(input.wasInteracted), processingKey: input.processingKey,
                    confidence: input.confidence, orphanState: 'live', retentionExpiresAt: input.retentionExpiresAt, occurrenceKey,
                });
                accepted += 1;
            }
            entry.encounterCount += 1;
            entry.lastEncounteredAt = input.encounteredAt || now;
            entry.firstEncounteredAt ||= input.encounteredAt || now;
            if (input.documentId || input.mediaId) entry.documentCount = new Set(data.occurrences.filter((occurrence) => occurrence.lexicalEntryId === entry.id).map((occurrence) => occurrence.documentId || occurrence.mediaId)).size;
            if (input.wasInteracted) entry.activeEvidenceCount += 1; else entry.passiveEvidenceCount += 1;
            if (!entries.some((value) => value.id === entry.id)) entries.push(entry);
        }
        data.occurrences = data.occurrences.slice(-10_000);
        writeBrowserLexiconData(data);
        return { accepted, coalesced, entries } satisfies EncounterBatchResult;
    },
    list_language_occurrences: async (args) => {
        const data = readBrowserLexiconData();
        const occurrences = data.occurrences.filter((occurrence) => occurrence.profileId === args.profileId &&
            (!args.entryId || occurrence.lexicalEntryId === args.entryId) &&
            (!args.documentId || occurrence.documentId === args.documentId) &&
            (!args.mediaId || occurrence.mediaId === args.mediaId) &&
            (!args.languageTag || occurrence.languageTag === args.languageTag)).sort((a, b) => b.encounteredAt - a.encounteredAt);
        return browserLexiconPage(occurrences, Number(args.offset) || 0, Number(args.limit) || 50);
    },
    record_language_lookup: async (args) => {
        const data = readBrowserLexiconData();
        const input = (args.input || {}) as LookupInput;
        const now = input.lookedUpAt || Math.floor(Date.now() / 1000);
        const entry = input.profileId ? browserLexicalEntry(data, input, now) : undefined;
        if (entry) {
            entry.lookupCount += 1;
            entry.updatedAt = now;
        }
        const event: LanguageLookupEvent = {
            id: uuidv4(), profileId: input.profileId, lexicalEntryId: entry?.id, surface: input.surface,
            normalized: input.surface.trim().toLowerCase(), documentId: input.documentId, mediaId: input.mediaId,
            sourceAnchor: input.sourceAnchor, lookedUpAt: now, providerId: input.providerId, providerVersion: input.providerVersion,
        };
        data.lookups = [event, ...data.lookups].slice(0, 2_000);
        writeBrowserLexiconData(data);
        return event;
    },
    migrate_language_lookup_history: async (args) => {
        const records = (Array.isArray(args.records) ? args.records : []) as LegacyLookupRecord[];
        for (const record of records) await commandHandlers.record_language_lookup({ input: { profileId: args.profileId, surface: record.word, lookedUpAt: record.lastSeenAt } });
        return records.length;
    },
    apply_language_lexical_override: async (args) => {
        const data = readBrowserLexiconData();
        const input = (args.input || {}) as LexicalEntryOverride;
        const entry = data.entries.find((value) => value.profileId === input.profileId && value.id === input.entryId);
        if (!entry) throw new Error(`Lexical entry ${input.entryId}`);
        Object.assign(entry, { ...input, updatedAt: Math.floor(Date.now() / 1000), version: entry.version + 1 });
        writeBrowserLexiconData(data);
        return entry;
    },
    export_language_lexicon: async (args) => {
        const data = readBrowserLexiconData();
        const profileId = String(args.profileId || '');
        const occurrences = data.occurrences.filter((occurrence) => occurrence.profileId === profileId);
        return {
            schemaVersion: 1, profileId, exportedAt: Math.floor(Date.now() / 1000),
            entries: data.entries.filter((entry) => entry.profileId === profileId), surfaces: [], analyses: [],
            occurrences: args.includeOccurrences ? occurrences.slice(Number(args.occurrenceOffset) || 0, (Number(args.occurrenceOffset) || 0) + Math.min(100, Number(args.occurrenceLimit) || 50)) : [],
            lookupEvents: data.lookups.filter((lookup) => lookup.profileId === profileId), occurrencesIncluded: Boolean(args.includeOccurrences),
            occurrenceOffset: Number(args.occurrenceOffset) || 0, occurrenceLimit: Math.min(100, Number(args.occurrenceLimit) || 50), occurrenceTotal: occurrences.length,
        } satisfies LanguageLexiconExport;
    },
    serialize_language_lexicon_for_sync: async (args) => commandHandlers.export_language_lexicon({ ...args, includeOccurrences: false }),
    // Browser/PWA profile persistence mirrors the native contract using a
    // scoped localStorage record. No network or provider is required for any
    // profile/association action.
    get_language_profiles: async (args) => scopedBrowserProfiles(readBrowserLanguageProfileData(), args).profiles,
    get_language_profile: async (args) => {
        const { profiles } = scopedBrowserProfiles(readBrowserLanguageProfileData(), args);
        return profiles.find((profile) => profile.id === args.id) ?? null;
    },
    create_language_profile: async (args) => {
        const data = readBrowserLanguageProfileData();
        const input = (args.input ?? {}) as Record<string, any>;
        const scope = browserScope(args);
        if (!String(input.name || '').trim()) throw new Error('Profile name cannot be empty');
        if (!isValidBcp47(String(input.targetLanguage || '')) || !isValidBcp47(String(input.baseLanguage || ''))) {
            throw new Error('Target and base languages must be valid BCP-47 tags');
        }
        const now = new Date().toISOString();
        const profile: LanguageProfile = {
            id: String(input.id || uuidv4()),
            accountId: scope.accountId,
            workspaceId: scope.workspaceId,
            name: String(input.name).trim(),
            targetLanguage: canonicalizeLanguageTag(String(input.targetLanguage)),
            baseLanguage: canonicalizeLanguageTag(String(input.baseLanguage)),
            proficiency: typeof input.proficiency === 'string' ? input.proficiency : undefined,
            preferences: { ...DEFAULT_PROFILE_PREFERENCES, ...(input.preferences || {}) },
            processingConfig: { ...DEFAULT_PROFILE_PROCESSING_CONFIG, ...(input.processingConfig || {}) },
            createdAt: now,
            updatedAt: now,
            lifecycle: 'active',
            version: 1,
        };
        if (data.profiles.some((value) => value.id === profile.id)) throw new Error(`Language profile ${profile.id} already exists`);
        data.profiles.push(profile);
        writeBrowserLanguageProfileData(data);
        return profile;
    },
    update_language_profile: async (args) => {
        const data = readBrowserLanguageProfileData();
        const { scope } = scopedBrowserProfiles(data, args);
        const profile = data.profiles.find((value) => value.id === args.id && value.accountId === scope.accountId && value.workspaceId === scope.workspaceId && value.lifecycle !== 'deleted');
        if (!profile) throw new Error(`Language profile ${String(args.id)}`);
        const input = (args.input ?? {}) as Record<string, any>;
        if (input.name !== undefined && !String(input.name).trim()) throw new Error('Profile name cannot be empty');
        if (input.targetLanguage !== undefined && !isValidBcp47(String(input.targetLanguage))) throw new Error('Invalid target language');
        if (input.baseLanguage !== undefined && !isValidBcp47(String(input.baseLanguage))) throw new Error('Invalid base language');
        Object.assign(profile, {
            ...(input.name !== undefined ? { name: String(input.name).trim() } : {}),
            ...(input.targetLanguage !== undefined ? { targetLanguage: canonicalizeLanguageTag(String(input.targetLanguage)) } : {}),
            ...(input.baseLanguage !== undefined ? { baseLanguage: canonicalizeLanguageTag(String(input.baseLanguage)) } : {}),
            ...(input.proficiency !== undefined ? { proficiency: input.proficiency } : {}),
            ...(input.preferences ? { preferences: { ...profile.preferences, ...input.preferences } } : {}),
            ...(input.processingConfig ? { processingConfig: { ...profile.processingConfig, ...input.processingConfig } } : {}),
            ...(input.lifecycle ? { lifecycle: input.lifecycle } : {}),
            updatedAt: new Date().toISOString(),
            version: profile.version + 1,
        });
        writeBrowserLanguageProfileData(data);
        return profile;
    },
    archive_language_profile: async (args) => commandHandlers.update_language_profile({ ...args, input: { lifecycle: 'archived' } }),
    delete_language_profile: async (args) => {
        const data = readBrowserLanguageProfileData();
        const { scope, associations } = scopedBrowserProfiles(data, args);
        const profile = data.profiles.find((value) => value.id === args.id && value.accountId === scope.accountId && value.workspaceId === scope.workspaceId && value.lifecycle !== 'deleted');
        if (!profile) throw new Error(`Language profile ${String(args.id)}`);
        const owned = associations.filter((association) => association.profileId === profile.id);
        const documentIds = new Set(owned.filter((association) => association.contentType === 'document').map((association) => association.contentId));
        profile.lifecycle = 'deleted';
        profile.updatedAt = new Date().toISOString();
        profile.version += 1;
        data.associations = data.associations.filter((association) => association.profileId !== profile.id);
        const scopeKey = browserScopeKey(scope);
        if (data.activeProfileIds[scopeKey] === profile.id) data.activeProfileIds[scopeKey] = null;
        writeBrowserLanguageProfileData(data);
        return {
            profileId: profile.id,
            removedAssociations: owned.length,
            removedProfileDerivedData: 0,
            retainedDocuments: documentIds.size,
            retainedLearningItems: 0,
        };
    },
    get_active_language_profile: async (args) => {
        const data = readBrowserLanguageProfileData();
        const { profiles, scope } = scopedBrowserProfiles(data, args);
        const activeProfileId = data.activeProfileIds[browserScopeKey(scope)] ?? null;
        return profiles.find((profile) => profile.id === activeProfileId && profile.lifecycle === 'active') ?? null;
    },
    set_active_language_profile: async (args) => {
        const data = readBrowserLanguageProfileData();
        const { profiles, scope } = scopedBrowserProfiles(data, args);
        if (args.profileId !== null && args.profileId !== undefined && !profiles.some((profile) => profile.id === args.profileId && profile.lifecycle === 'active')) throw new Error('Only an active language profile can be selected');
        data.activeProfileIds[browserScopeKey(scope)] = typeof args.profileId === 'string' ? args.profileId : null;
        writeBrowserLanguageProfileData(data);
        return profiles.find((profile) => profile.id === data.activeProfileIds[browserScopeKey(scope)]) ?? null;
    },
    get_language_profile_associations: async (args) => {
        const { associations } = scopedBrowserProfiles(readBrowserLanguageProfileData(), args);
        return associations.filter((association) =>
            (args.contentType === undefined || association.contentType === args.contentType) &&
            (args.contentId === undefined || association.contentId === args.contentId) &&
            (args.profileId === undefined || association.profileId === args.profileId),
        );
    },
    associate_language_profile_content: async (args) => {
        const data = readBrowserLanguageProfileData();
        const input = (args.input ?? {}) as Record<string, any>;
        const { scope, profiles } = scopedBrowserProfiles(data, args);
        const profile = profiles.find((value) => value.id === input.profileId);
        if (!profile) throw new Error(`Language profile ${String(input.profileId)}`);
        const current = data.associations.find((association) => association.profileId === input.profileId && association.contentType === input.contentType && association.contentId === input.contentId && association.accountId === scope.accountId && association.workspaceId === scope.workspaceId);
        const mode = current && current.mode !== 'auto' && input.mode === 'auto' ? current.mode : input.mode;
        const association: LanguageProfileAssociation = current || {
            id: String(input.id || uuidv4()),
            accountId: scope.accountId,
            workspaceId: scope.workspaceId,
            profileId: String(input.profileId),
            contentType: input.contentType,
            contentId: String(input.contentId),
            mode,
            detectionEvidence: browserEvidence(input.detectionEvidence),
            suggestionDismissed: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            version: 1,
        };
        Object.assign(association, {
            mode,
            detectionEvidence: browserEvidence(input.detectionEvidence),
            suggestionDismissed: Boolean(input.suggestionDismissed || mode === 'disabled'),
            updatedAt: new Date().toISOString(),
            version: association.version + (current ? 1 : 0),
        });
        if (!current) data.associations.push(association);
        writeBrowserLanguageProfileData(data);
        return association;
    },
    resolve_language_profile_context: async (args) => {
        const data = readBrowserLanguageProfileData();
        const { profiles, associations } = scopedBrowserProfiles(data, args);
        const explicit = typeof args.explicitProfileId === 'string' ? args.explicitProfileId : undefined;
        const profile = profiles.find((value) => value.id === explicit && value.lifecycle === 'active');
        const association = associations.find((value) => value.contentType === args.contentType && value.contentId === args.contentId && value.mode === 'enabled' && (!explicit || value.profileId === explicit));
        if (!profile && !association) return null;
        const resolvedProfile = profile || profiles.find((value) => value.id === association?.profileId && value.lifecycle === 'active');
        if (!resolvedProfile) return null;
        return {
            profile: resolvedProfile,
            association: association || {
                id: `explicit-${resolvedProfile.id}-${String(args.contentId)}`,
                accountId: resolvedProfile.accountId,
                workspaceId: resolvedProfile.workspaceId,
                profileId: resolvedProfile.id,
                contentType: args.contentType,
                contentId: String(args.contentId),
                mode: 'enabled',
                suggestionDismissed: false,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                version: resolvedProfile.version,
            },
            source: explicit ? 'explicit_override' : 'confirmed_association',
            contextVersion: Math.max(resolvedProfile.version, association?.version || 0),
        };
    },
    get_language_profile_suggestion: async (args) => {
        const data = readBrowserLanguageProfileData();
        const { profiles, associations } = scopedBrowserProfiles(data, args);
        const evidence = browserEvidence(args.evidence);
        if (!evidence || !isValidBcp47(evidence.language)) return null;
        const primary = evidence.language.split('-')[0].toLowerCase();
        const profile = profiles.find((value) => value.lifecycle === 'active' && value.targetLanguage.split('-')[0].toLowerCase() === primary && !associations.some((association) => association.profileId === value.id && association.contentType === args.contentType && association.contentId === args.contentId && (association.mode !== 'auto' || association.suggestionDismissed)));
        return profile ? { profile, contentType: args.contentType, contentId: String(args.contentId), evidence } : null;
    },
    dismiss_language_profile_suggestion: async (args) => commandHandlers.associate_language_profile_content({
        ...args,
        input: {
            profileId: args.profileId,
            contentType: args.contentType,
            contentId: args.contentId,
            mode: 'auto',
            detectionEvidence: args.evidence,
            suggestionDismissed: true,
        },
    }),
    export_language_profiles: async (args) => {
        const data = readBrowserLanguageProfileData();
        const { scope, profiles, associations } = scopedBrowserProfiles(data, args);
        return { schemaVersion: 1, scope, exportedAt: new Date().toISOString(), activeProfileId: data.activeProfileIds[browserScopeKey(scope)] || undefined, profiles, associations } satisfies LanguageProfileExport;
    },
    import_language_profiles: async (args) => {
        const data = readBrowserLanguageProfileData();
        const payload = args.payload as LanguageProfileExport;
        const { scope } = scopedBrowserProfiles(data, args);
        if (payload.scope.accountId !== scope.accountId || payload.scope.workspaceId !== scope.workspaceId) throw new Error('Language profile import scope does not match the current account/workspace');
        if (args.conflict === 'replace') {
            data.profiles = data.profiles.filter((profile) => profile.accountId !== scope.accountId || profile.workspaceId !== scope.workspaceId);
            data.associations = data.associations.filter((association) => association.accountId !== scope.accountId || association.workspaceId !== scope.workspaceId);
        }
        for (const profile of payload.profiles || []) {
            const index = data.profiles.findIndex((value) => value.id === profile.id);
            if (index < 0) data.profiles.push(profile); else if (new Date(profile.updatedAt).getTime() >= new Date(data.profiles[index].updatedAt).getTime()) data.profiles[index] = profile;
        }
        for (const association of payload.associations || []) {
            const index = data.associations.findIndex((value) => value.profileId === association.profileId && value.contentType === association.contentType && value.contentId === association.contentId && value.accountId === scope.accountId && value.workspaceId === scope.workspaceId);
            if (index < 0) data.associations.push(association); else if (new Date(association.updatedAt).getTime() >= new Date(data.associations[index].updatedAt).getTime() || data.associations[index].mode === 'auto') data.associations[index] = association;
        }
        const scopeKey = browserScopeKey(scope);
        data.activeProfileIds[scopeKey] = payload.activeProfileId || (args.conflict === 'replace' ? null : data.activeProfileIds[scopeKey] || null);
        writeBrowserLanguageProfileData(data);
        return commandHandlers.export_language_profiles(args);
    },
    serialize_language_profiles_for_sync: async (args) => {
        const payload = await commandHandlers.export_language_profiles(args) as LanguageProfileExport;
        return { schemaVersion: payload.schemaVersion, scope: payload.scope, changedAt: new Date().toISOString(), activeProfileId: payload.activeProfileId, profiles: payload.profiles, associations: payload.associations } satisfies LanguageProfileSyncEnvelope;
    },
    apply_language_profiles_sync: async (args) => commandHandlers.import_language_profiles({ ...args, payload: {
        schemaVersion: (args.payload as LanguageProfileSyncEnvelope).schemaVersion,
        scope: (args.payload as LanguageProfileSyncEnvelope).scope,
        exportedAt: (args.payload as LanguageProfileSyncEnvelope).changedAt,
        activeProfileId: (args.payload as LanguageProfileSyncEnvelope).activeProfileId,
        profiles: (args.payload as LanguageProfileSyncEnvelope).profiles,
        associations: (args.payload as LanguageProfileSyncEnvelope).associations,
    }, conflict: 'merge' }),
    // Bounded equivalent of the native startup snapshot. Browser mode has no
    // collection table, so it exposes the same stable default collection and
    // applies the projection locally without returning content or covers.
    get_startup_snapshot: async (args) => {
        const documentLimit = Math.min(Math.max(Number(args.documentLimit) || 50, 1), 50);
        const documentOffset = Math.max(Number(args.documentOffset) || 0, 0);
        const progressLimit = Math.min(Math.max(Number(args.progressLimit) || 10, 1), 10);
        const queueLimit = Math.min(Math.max(Number(args.queueLimit) || 50, 1), 50);
        const includeQueue = Boolean(args.includeQueue);
        const activeCollectionId = '00000000-0000-0000-0000-000000000001';
        const allDocs = await db.getDocuments();
        const docs = allDocs
            .filter((doc) => {
                const collectionId = (doc as any).collection_id;
                return !collectionId || collectionId === activeCollectionId;
            })
            .sort((a, b) => String(b.date_added).localeCompare(String(a.date_added)));
        const toStartupDocument = (doc: any) => ({
            id: doc.id,
            collectionId: doc.collection_id || activeCollectionId,
            title: doc.title || 'Untitled',
            filePath: doc.file_path || '',
            fileType: doc.file_type || 'other',
            totalPages: doc.total_pages ?? null,
            currentPage: doc.current_page ?? null,
            currentScrollPercent: doc.current_scroll_percent ?? null,
            currentCfi: doc.current_cfi ?? null,
            currentViewState: doc.current_view_state ?? null,
            positionJson: doc.position_json ?? null,
            progressPercent: doc.progress_percent ?? 0,
            category: doc.category ?? null,
            tags: Array.isArray(doc.tags) ? doc.tags : [],
            dateAdded: doc.date_added,
            dateModified: doc.date_modified,
            dateLastReviewed: doc.date_last_reviewed ?? null,
            extractCount: doc.extract_count ?? 0,
            learningItemCount: doc.learning_item_count ?? 0,
            priorityRating: doc.priority_rating ?? 0,
            prioritySlider: doc.priority_slider ?? 0,
            priorityScore: doc.priority_score ?? 0,
            priorityExplicitlySet: Boolean(doc.priority_explicitly_set),
            isArchived: Boolean(doc.is_archived),
            isFavorite: Boolean(doc.is_favorite),
            isDismissed: Boolean(doc.is_dismissed),
            nextReadingDate: doc.next_reading_date ?? null,
            readingCount: doc.reading_count ?? 0,
            stability: doc.stability ?? null,
            difficulty: doc.difficulty ?? null,
            reps: doc.reps ?? null,
            totalTimeSpent: doc.total_time_spent ?? null,
            consecutiveCount: doc.consecutive_count ?? null,
        });
        const startupDocs = docs.map(toStartupDocument);
        const progressDocs = startupDocs
            .filter((doc: any) => !doc.isArchived && (doc.progressPercent ?? 0) < 100)
            .sort((a: any, b: any) => String(b.dateModified).localeCompare(String(a.dateModified)))
            .slice(0, progressLimit)
            .map((doc: any) => ({
                id: doc.id,
                progress: doc.progressPercent ?? 0,
                title: doc.title,
                dateModified: toUnixSeconds(doc.dateModified),
                dateAdded: toUnixSeconds(doc.dateAdded),
            }));
        const dueDocs = startupDocs.filter((doc: any) =>
            !doc.isArchived && !doc.isDismissed &&
            (!doc.nextReadingDate || doc.nextReadingDate <= new Date().toISOString())
        );
        const [dueExtracts, dueLearningItems] = await Promise.all([
            db.getDueExtracts(),
            db.getDueLearningItems(),
        ]);
        const dueCount = dueDocs.length + dueExtracts.filter((item) =>
            startupDocs.some((doc: any) => doc.id === item.document_id)
        ).length + dueLearningItems.filter((item) =>
            !item.document_id || startupDocs.some((doc: any) => doc.id === item.document_id)
        ).length;
        let queue: any[] = [];
        let queueTotal = 0;
        if (includeQueue) {
            const allQueue = await (args.queueMode === 'due-today'
                ? commandHandlers.get_due_documents_only({ collectionId: activeCollectionId, orderingMode: args.orderingMode })
                : commandHandlers.get_due_queue_items({ collectionId: activeCollectionId, orderingMode: args.orderingMode })) as any[];
            queueTotal = Array.isArray(allQueue) ? allQueue.length : 0;
            queue = Array.isArray(allQueue) ? allQueue.slice(0, queueLimit) : [];
        }
        const hasMoreDocuments = docs.length > documentOffset + documentLimit;
        const hasMoreQueue = queueTotal > queueLimit;
        return {
            version: 1,
            collections: [{
                id: activeCollectionId,
                name: 'Personal',
                icon: null,
                color: null,
                isDefault: true,
                createdAt: new Date(0).toISOString(),
                updatedAt: new Date().toISOString(),
            }],
            activeCollectionId,
            documents: {
                items: startupDocs.slice(documentOffset, documentOffset + documentLimit),
                total: docs.length,
                hasMore: hasMoreDocuments,
                nextOffset: hasMoreDocuments ? documentOffset + documentLimit : null,
            },
            queue: {
                items: queue,
                total: queueTotal,
                hasMore: hasMoreQueue,
                nextOffset: hasMoreQueue ? queueLimit : null,
            },
            continueReading: progressDocs,
            dueCount,
        };
    },
    // Document commands
    get_documents: async (args) => {
        let docs = await db.getDocuments();
        const collectionId = args?.collectionId as string | null | undefined;
        if (args?.captureSource === "browser-extension") {
            docs = docs.filter(doc => !doc.is_archived && !doc.is_dismissed && browserCaptureSourceUrl(doc.metadata, doc.file_path));
            docs.sort((a, b) => Date.parse(b.date_added) - Date.parse(a.date_added) || b.id.localeCompare(a.id));
        } else if (args?.captureSource === "share-target") {
            docs = docs.filter(doc => !doc.is_archived && !doc.is_dismissed && hasShareCaptureEvidence(doc.metadata));
            docs.sort((a, b) => Date.parse(b.date_added) - Date.parse(a.date_added) || b.id.localeCompare(a.id));
        } else if (args?.captureSource != null) {
            throw new Error(`Unsupported capture source: ${String(args.captureSource)}`);
        }
        if (collectionId) {
            // Collections aren't modeled in the browser backend, so documents are
            // created without a collection_id. Treat such documents as members of
            // the default collection so they still appear in the list (and in the
            // Flashcard Studio document picker). Documents with an explicit
            // collection_id must match exactly.
            docs = docs.filter((doc) => {
                const docCollectionId = (doc as any).collection_id;
                return !docCollectionId || docCollectionId === collectionId;
            });
        }
        return toCamelCase(docs);
    },

    get_browser_capture_documents: async (args) => {
        const limit = Math.max(1, Math.min(100, Math.floor(Number(args?.limit) || 6)));
        const offset = Math.max(0, Math.floor(Number(args?.offset) || 0));
        const documents = await db.getDocuments();
        const items = documents.filter(doc => !doc.is_archived && !doc.is_dismissed)
            .flatMap(doc => {
                const sourceUrl = browserCaptureSourceUrl(doc.metadata, doc.file_path);
                if (!sourceUrl || !Number.isFinite(Date.parse(doc.date_added))) return [];
                return [{ document_id: doc.id, title: doc.title, file_type: doc.file_type,
                    source_url: sourceUrl, date_added: doc.date_added,
                    cover_image_url: doc.cover_image_url ?? null, cover_image_source: doc.cover_image_source ?? null }];
            }).sort((a, b) => Date.parse(b.date_added) - Date.parse(a.date_added) || b.document_id.localeCompare(a.document_id));
        return { items: items.slice(offset, offset + limit), total_count: items.length, limit, offset };
    },

    get_capture_documents: async (args) => {
        const source = args?.source;
        if (source !== "browser-extension" && source !== "share-target") {
            throw new Error(`Unsupported capture source: ${String(source)}`);
        }
        const limit = Math.max(1, Math.min(100, Math.floor(Number(args?.limit) || 6)));
        const offset = Math.max(0, Math.floor(Number(args?.offset) || 0));
        const documents = await db.getDocuments();
        const items = documents.filter(doc => !doc.is_archived && !doc.is_dismissed)
            .flatMap(doc => {
                if (!Number.isFinite(Date.parse(doc.date_added))) return [];
                const sourceUrl = source === "browser-extension"
                    ? browserCaptureSourceUrl(doc.metadata, doc.file_path)
                    : hasShareCaptureEvidence(doc.metadata) ? shareCaptureSourceUrl(doc.metadata, doc.file_path) : null;
                if (source === "browser-extension" && !sourceUrl) return [];
                if (source === "share-target" && !hasShareCaptureEvidence(doc.metadata)) return [];
                return [{ document_id: doc.id, title: doc.title, file_type: doc.file_type,
                    source_url: sourceUrl, date_added: doc.date_added,
                    cover_image_url: doc.cover_image_url ?? null, cover_image_source: doc.cover_image_source ?? null }];
            }).sort((a, b) => Date.parse(b.date_added) - Date.parse(a.date_added) || b.document_id.localeCompare(a.document_id));
        return { items: items.slice(offset, offset + limit), total_count: items.length, limit, offset };
    },

    merge_document_metadata: async (args) => {
        const id = String(args?.id ?? "");
        const updates = args?.updates;
        if (!id || !updates || typeof updates !== "object" || Array.isArray(updates)) {
            throw new Error("Document metadata patch must be an object");
        }
        const current = await db.getDocument(id);
        if (!current) throw new Error(`Document ${id} not found`);
        const existing = current.metadata ?? {};
        const incoming = updates as Record<string, unknown>;
        const capture = existing.captureProvenance as Record<string, unknown> | undefined;
        const legacyBrowser = !capture && existing.source === "browser_extension";
        const captureProvenance = capture ?? (legacyBrowser ? {
            source: "browser_extension", itemType: "page",
            sourceUrl: browserCaptureSourceUrl(existing, current.file_path) ?? undefined,
            capturedAt: current.date_added, schemaVersion: 1,
        } : undefined);
        const shareCurrent = existing.shareProvenance as Record<string, unknown> | null | undefined;
        const shareIncoming = incoming.shareProvenance as Record<string, unknown> | undefined;
        const metadata = {
            ...existing,
            ...incoming,
            ...(captureProvenance ? { captureProvenance } : {}),
            ...(shareIncoming ? { shareProvenance: { ...(shareCurrent ?? {}), ...shareIncoming } } : {}),
        };
        await db.updateDocument(id, { metadata });
    },

    get_document: async (args) => {
        const id = args.id as string;
        const doc = await db.getDocument(id);
        return doc ? toCamelCase(doc) : null;
    },

    create_document: async (args) => {
        const doc = await db.createDocument({
            title: args.title as string,
            file_path: args.filePath as string,
            file_type: args.fileType as string,
        });
        return toCamelCase(doc);
    },

    set_document_privacy: async (args) => {
        if (typeof args.isLocalOnly !== 'boolean' || typeof args.isAiExcluded !== 'boolean'
            || !Number.isInteger(args.expectedVersion)) throw new Error('Invalid document privacy request');
        return toCamelCase(await db.setDocumentPrivacy(args.id as string, args.isLocalOnly,
            args.isAiExcluded, args.expectedVersion as number));
    },

    update_document: async (args) => {
        const id = args.id as string;
        const updates = args.updates as Record<string, unknown>;
        // Convert camelCase updates back to snake_case for DB
        const dbUpdates: Record<string, unknown> = {};
        for (const key in updates) {
            const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
            dbUpdates[snakeKey] = updates[key];
        }
        const doc = await db.updateDocument(id, dbUpdates);
        return toCamelCase(doc);
    },

    update_document_progress: async (args) => {
        const id = args.id as string;
        const currentPage = args.current_page as number | null | undefined;
        const scrollPercent = args.current_scroll_percent as number | null | undefined;
        const currentCfi = args.current_cfi as string | null | undefined;

        const updates: Partial<db.Document> = {
            current_page: currentPage,
            current_scroll_percent: scrollPercent,
            current_cfi: currentCfi,
            sync_version: Date.now(),
        };

        // Also update position_json to keep unified position in sync
        // Try to get existing position first
        const existingDoc = await db.getDocument(id);
        let position: DocumentPosition | null = null;

        if (existingDoc?.position_json) {
            try {
                position = JSON.parse(existingDoc.position_json);
            } catch {
                position = null;
            }
        }

        // Create new unified position based on what's being updated and document type
        // For YouTube videos and other time-based media, use time position instead of page position
        const isTimeBasedMedia = existingDoc?.file_type === 'youtube' ||
                                 existingDoc?.file_type === 'audio' ||
                                 existingDoc?.file_type === 'video';

        if (isTimeBasedMedia && currentPage !== undefined && currentPage !== null) {
            // For time-based media, use time position (seconds)
            position = { type: 'time', seconds: currentPage };
        } else if (currentPage !== undefined && currentPage !== null) {
            position = { type: 'page', page: currentPage };
        } else if (scrollPercent !== undefined && scrollPercent !== null) {
            position = { type: 'scroll', percent: scrollPercent };
        } else if (currentCfi !== undefined && currentCfi !== null) {
            position = { type: 'cfi', cfi: currentCfi };
        }

        if (position) {
            let progress = getPositionProgress(position);

            // For page-based positions, calculate progress if we have total pages
            if (progress === null && position.type === 'page' && existingDoc?.total_pages) {
                progress = ((position.page - 1) / existingDoc.total_pages) * 100;
            }

            updates.position_json = JSON.stringify(position);
            updates.progress_percent = progress ?? existingDoc?.progress_percent ?? 0;
        }

        const cleaned: Record<string, unknown> = {};
        Object.entries(updates).forEach(([key, value]) => {
            if (value !== undefined) {
                cleaned[key] = value === null ? undefined : value;
            }
        });
        const doc = await db.updateDocument(id, cleaned);
        return toCamelCase(doc);
    },

    get_document_position: async (args) => {
        const id = (args.document_id ?? args.documentId) as string;
        if (!id) return null;
        const doc = await db.getDocument(id);
        if (!doc?.position_json) return null;
        try {
            return JSON.parse(doc.position_json) as unknown;
        } catch (error) {
            console.warn('[Browser] Failed to parse position_json for document', id, error);
            return null;
        }
    },

    save_document_position: async (args) => {
        const id = (args.document_id ?? args.documentId) as string;
        const position = args.position as unknown;
        if (!id || !position) return null;
        const positionObj = position as DocumentPosition;
        let progress = getPositionProgress(positionObj);

        // For page-based positions, calculate progress if we have total pages
        if (progress === null && positionObj.type === 'page') {
            const doc = await db.getDocument(id);
            if (doc?.total_pages) {
                progress = (positionObj.page / doc.total_pages) * 100;
            }
        }

        await db.updateDocument(id, {
            position_json: JSON.stringify(position),
            progress_percent: progress ?? 0,
        });
        return null;
    },

    get_documents_with_progress: async (args) => {
        const limit = (args.limit as number) || 50;
        const docs = await db.getDocumentsWithProgress(limit);
        // Return as tuples: [id, progress, title, date_modified, date_added]
        // Convert ISO timestamps to Unix seconds at the transport boundary.
        return docs.map((doc) => [
            doc.id,
            doc.progress_percent || 0,
            doc.title,
            toUnixSeconds(doc.date_modified),
            toUnixSeconds(doc.date_added),
        ]);
    },

    get_document_progress: async (args) => {
        const id = (args.document_id ?? args.documentId) as string;
        if (!id) return null;
        const doc = await db.getDocument(id);
        return doc?.progress_percent ?? null;
    },

    get_daily_reading_stats: async (_args) => {
        // Return empty array for now - daily reading stats not fully implemented in browser mode
        // This is used for reading streak calculations
        return [];
    },

    update_document_content: async (args) => {
        const id = args.id as string;
        const content = args.content as string;
        const doc = await db.updateDocument(id, { content });
        return toCamelCase(doc);
    },

    // Extract text from existing document (for documents imported before text extraction was added)
    extract_document_text: async (args) => {
        const id = args.id as string;
        const doc = await db.getDocument(id);
        if (!doc) {
            throw new Error(`Document ${id} not found`);
        }

        // If document already has content, return it
        if (doc.content && doc.content.length > 0) {
            return { content: doc.content, extracted: false };
        }

        // Try to get the file and extract text
        const filePath = doc.file_path;
        const fileType = doc.file_type?.toLowerCase() || '';

        if ((fileType === 'pdf' || fileType === 'epub' || fileType === 'html') &&
            (filePath.startsWith('browser-file://') || filePath.startsWith('browser-fetched://'))) {
            // Try to get from in-memory store first, then from IndexedDB
            const browserFile = getBrowserFile(filePath);
            let arrayBuffer: ArrayBuffer | null = null;

            if (browserFile) {
                arrayBuffer = await browserFile.arrayBuffer();
            } else {
                // Try to get from IndexedDB file store by path
                let storedFile = await db.getFile(filePath);

                // If not found by path, try by filename (for files stored before path-based storage)
                if (!storedFile) {
                    const filename = filePath.split('/').pop() || '';
                    storedFile = await db.getFileByName(filename);
                }

                if (storedFile && storedFile.blob) {
                    try {
                        arrayBuffer = await storedFile.blob.arrayBuffer();
                    } catch (blobError) {
                        console.warn('[Browser] File blob is no longer readable, may have been cleared:', blobError);
                        await db.deleteFile(storedFile.id);
                    }
                }
            }

            if (arrayBuffer) {
                let extractedContent = '';

                if (fileType === 'html') {
                    try {
                        const text = new TextDecoder().decode(arrayBuffer);
                        const parser = new DOMParser();
                        const doc = parser.parseFromString(text, 'text/html');

                        doc.querySelectorAll('script, style').forEach(el => el.remove());

                        extractedContent = doc.body.textContent || doc.body.innerText || '';
                        extractedContent = extractedContent
                            .replace(/\s+/g, ' ')
                            .replace(/\n\s*\n/g, '\n\n')
                            .trim();

                        if (extractedContent.length > 50000) {
                            // Truncate very long content
                            extractedContent = extractedContent.substring(0, 50000) + '\n\n... (content truncated)';
                        }
                    } catch (error) {
                        console.warn('[Browser] Failed to extract HTML text:', error);
                    }
                } else if (fileType === 'epub') {
                    extractedContent = await extractEpubText(arrayBuffer);
                } else if (fileType === 'pdf') {
                    extractedContent = await extractPdfText(arrayBuffer);
                }

                if (extractedContent) {
                    await db.updateDocument(id, { content: extractedContent });
                    return { content: extractedContent, extracted: true };
                }
            }
        }

        return { content: '', extracted: false };
    },

    update_document_priority: async (args) => {
        const id = args.id as string;
        const rating = Number(args.rating ?? 0);
        const slider = Math.max(0, Math.min(100, Math.round(Number(args.slider ?? 0))));
        const derivedRating = slider > 0
            ? (slider >= 81 ? 5 : slider >= 61 ? 4 : slider >= 41 ? 3 : slider >= 21 ? 2 : 1)
            : (rating >= 1 && rating <= 5 ? rating : 0);
        const priorityScore = slider;
        const doc = await db.updateDocument(id, {
            priority_rating: derivedRating,
            priority_slider: slider,
            priority_score: priorityScore,
            priority_explicitly_set: 1,
            date_modified: new Date().toISOString(),
        });
        return toCamelCase(doc);
    },

    bulk_set_document_priority: async (args) => {
        const ids = (args.documentIds ?? args.document_ids ?? []) as string[];
        const rawSlider = Number(args.slider ?? 0);
        const slider = Math.max(0, Math.min(100, Math.round(rawSlider)));
        const rating = slider > 0
            ? (slider >= 81 ? 5 : slider >= 61 ? 4 : slider >= 41 ? 3 : slider >= 21 ? 2 : 1)
            : 0;
        const succeeded: string[] = [];
        const failed: string[] = [];
        const errors: string[] = [];
        for (const id of ids) {
            try {
                await db.updateDocument(id, {
                    priority_rating: rating,
                    priority_slider: slider,
                    priority_score: slider,
                    priority_explicitly_set: 1,
                    date_modified: new Date().toISOString(),
                });
                succeeded.push(id);
            } catch (err) {
                failed.push(id);
                errors.push(err instanceof Error ? err.message : String(err));
            }
        }
        return { succeeded, failed, errors };
    },

    bulk_update_typed_item_priorities: async (args) => {
        const targets = args.targets as Array<{ kind: 'document' | 'extract' | 'learning-item' | 'rss-article' | 'podcast-episode' | 'video-extract'; id: string }>;
        const rssTargets = targets.filter((target) => target.kind === 'rss-article');
        let rssIds = new Set<string>();
        if (rssTargets.length) {
            const { getSubscribedFeedsAuto } = await import('../api/rss');
            rssIds = new Set((await getSubscribedFeedsAuto()).flatMap((feed) => feed.items.map((item) => item.id)));
        }
        const missing = rssTargets.filter((target) => !rssIds.has(target.id));
        const valid = targets.filter((target) => target.kind !== 'rss-article' || rssIds.has(target.id));
        const result = await db.setQueuePrioritiesAtomic(valid, Number(args.slider ?? 0));
        result.failed.push(...missing.map((target) => `${target.kind}:${target.id}`));
        result.errors.push(...missing.map((target) => `${target.kind}:${target.id}: item not found`));
        return result;
    },

    get_queue_external_priorities: async () => db.getQueueExternalPriorities(),

    dismiss_document: async ({ id, dismissed }) => {
        if (typeof id !== "string" || !id || typeof dismissed !== "boolean") {
            throw new Error("Invalid document dismissal");
        }
        const { submitFlagIfManaged } = await import("./readingContinuation/storage");
        const handled = await submitFlagIfManaged(
            await db.openDatabase(),
            id,
            "dismissed",
            dismissed
        );
        if (handled) {
            const doc = await db.getDocument(id);
            if (!doc) throw new Error(`Document ${id} not found`);
            return toCamelCase({ ...doc, is_dismissed: dismissed });
        }
        return toCamelCase(await db.updateDocument(id, { is_dismissed: dismissed }));
    },

    archive_document: async (args) => {
        const id = args.id as string;
        const archived = args.archived as boolean;
        const doc = await db.updateDocument(id, {
            is_archived: Boolean(archived),
            date_modified: new Date().toISOString(),
        });
        return toCamelCase(doc);
    },

    delete_document: async (args) => {
        const id = args.id as string;
        await db.deleteDocument(id);
        return null;
    },

    bulk_delete_documents: async (args) => {
        const ids = (args.documentIds ?? args.document_ids ?? []) as string[];
        const succeeded: string[] = [];
        const failed: string[] = [];
        const errors: string[] = [];
        for (const id of ids) {
            try {
                await db.deleteDocument(id);
                succeeded.push(id);
            } catch (e) {
                failed.push(id);
                errors.push(`${id}: ${e instanceof Error ? e.message : String(e)}`);
            }
        }
        return { succeeded, failed, errors };
    },

    bulk_move_documents_to_collection: async (args) => {
        const ids = (args.documentIds ?? args.document_ids ?? []) as string[];
        const collectionId = (args.collectionId ?? args.collection_id) as string;
        const succeeded: string[] = [];
        const failed: string[] = [];
        const errors: string[] = [];
        for (const id of ids) {
            try {
                await db.updateDocument(id, { collection_id: collectionId });
                succeeded.push(id);
            } catch (e) {
                failed.push(id);
                errors.push(`${id}: ${e instanceof Error ? e.message : String(e)}`);
            }
        }
        return { succeeded, failed, errors };
    },

    import_document: async (args) => {
        // In browser mode, file is passed as File object or base64
        const filePath = args.filePath as string;
        let fileName = filePath.split('/').pop() || filePath.split('\\').pop() || 'Untitled';
        let fileType = fileName.split('.').pop()?.toLowerCase() || 'pdf';
        let extractedContent = '';
        let finalFilePath = filePath;

        // browser-file://: new uploads from file picker / drag-drop (in-memory store).
        // browser-fetched://: files fetched via fetch_url_content and stored in IndexedDB.
        // Store the file locally in IndexedDB under its incoming key.
        let sourceFile: File | null = null;
        if (filePath.startsWith('browser-file://')) {
            const file = getBrowserFile(filePath);
            console.error(`[Browser] Looking up file in browser store:`, file ? `found (${file.size} bytes)` : 'not found');
            if (file) sourceFile = file;
        } else if (filePath.startsWith('browser-fetched://')) {
            const stored = await db.getFile(filePath);
            if (stored) {
                // Use the real filename (not the synthetic browser-fetched:// id) for title/type.
                if (stored.filename) {
                    fileName = stored.filename;
                    fileType = fileName.split('.').pop()?.toLowerCase() || fileType;
                }
                sourceFile = new File([stored.blob], stored.filename, { type: stored.content_type || stored.blob.type || '' });
            }
        }

        if (sourceFile) {
            // Store the file in IndexedDB under its original key.
            try {
                await db.storeFile(sourceFile, filePath);
            } catch (e) {
                console.warn('[Browser] file storage failed:', e);
            }
            finalFilePath = filePath;

            if (fileType === 'pdf' || fileType === 'epub') {
                try {
                    const arrayBuffer = await sourceFile.arrayBuffer();
                    extractedContent = fileType === 'epub'
                        ? await extractEpubText(arrayBuffer)
                        : await extractPdfText(arrayBuffer);
                } catch (error) {
                    console.warn(`[Browser] Failed to extract ${fileType.toUpperCase()} text:`, error);
                }
            }
        } else if (filePath.startsWith('browser-file://') || filePath.startsWith('browser-fetched://')) {
            console.warn('[Browser] File not found for import:', filePath);
        }

        const doc = await db.createDocument({
            title: fileName.replace(/\.[^/.]+$/, ''),
            file_path: finalFilePath,
            file_type: fileType,
            content: extractedContent || undefined,
            tags: [],
        });
        return toCamelCase(doc);
    },

    import_documents: async (args) => {
        const filePaths = args.filePaths as string[];
        const docs = [];
        for (const filePath of filePaths) {
            const doc = await commandHandlers.import_document({ filePath });
            docs.push(doc);
        }
        return docs;
    },

    import_pdf_highlights_as_extracts: async (args) => {
        const documentId = (args.documentId || args.document_id) as string;
        const doc = await db.getDocument(documentId);
        if (!doc) {
            throw new Error(`Document ${documentId} not found`);
        }

        const content = (doc.content || "").trim();
        if (!content) {
            return 0;
        }

        const snippets = content
            .split(/\n\s*\n/)
            .map((block) => block.trim())
            .filter(Boolean)
            .slice(0, 12);
        for (const snippet of snippets) {
            await db.createExtract({
                document_id: documentId,
                content: snippet,
                tags: ["imported-highlight"],
                highlight_color: "imported",
            });
        }
        return snippets.length;
    },

    import_podcast_audio_file: async (args) => {
        const filePath = args.filePath as string;
        const title =
            (args.title as string | undefined) ||
            filePath.split("/").pop()?.split("\\").pop() ||
            "Podcast Episode";
        const document = await db.createDocument({
            title: title.replace(/\.[^/.]+$/, ""),
            file_path: filePath,
            file_type: "audio",
            content: "Local transcription is only available in the desktop app backend.",
            tags: ["podcast", "audio"],
        });
        return {
            document: toCamelCase(document),
            transcript_segments: 0,
        };
    },

    // Podcast subscription & playback commands (browser backend).
    // Real IndexedDB-backed implementation so podcasts work on the PWA / Web
    // App the same way documents and RSS feeds do. Mirrors the Rust
    // subscribe_podcast/refresh/get_* commands using client-side RSS fetch +
    // parse (see lib/podcastFeedParser.ts).
    subscribe_podcast: async (args) => {
        const feedUrl = (args.feedUrl as string) || '';
        if (!feedUrl) throw new Error('subscribe_podcast: feedUrl is required');

        const feed = await fetchAndParsePodcastFeed(feedUrl);
        if (!feed) throw new Error('Failed to parse podcast feed');

        const { feedRecord, episodeRecords } = parsedFeedToRecords(feed);
        await db.subscribePodcastFeed(feedRecord);
        await db.upsertPodcastEpisodes(episodeRecords);

        return toCamelCase({
            ...feedRecord,
            episode_count: episodeRecords.length,
            unplayed_count: episodeRecords.filter((e) => !e.played).length,
        });
    },

    unsubscribe_podcast: async (args) => {
        const feedId = args.feedId as string;
        if (!feedId) return;
        await db.deleteEpisodesForFeed(feedId);
        await db.deletePodcastFeed(feedId);
    },

    get_podcast_feeds: async () => {
        const feeds = await db.getPodcastFeeds();
        const result = [];
        for (const feed of feeds) {
            const episodes = await db.getPodcastEpisodes({ feedId: feed.id });
            result.push({
                ...feed,
                episode_count: episodes.length,
                unplayed_count: episodes.filter((e) => !e.played).length,
            });
        }
        return toCamelCase(result);
    },

    refresh_podcast_feed: async (args) => {
        const feedId = args.feedId as string;
        const existing = await db.getPodcastFeed(feedId);
        if (!existing) throw new Error(`Podcast feed ${feedId} not found`);

        const feed = await fetchAndParsePodcastFeed(existing.feed_url);
        if (!feed) throw new Error('Failed to parse podcast feed on refresh');

        const { feedRecord, episodeRecords } = parsedFeedToRecords(feed);
        // Re-subscribe preserves subscribed_at / sort_order / auto-transcribe.
        await db.subscribePodcastFeed(feedRecord);
        await db.upsertPodcastEpisodes(episodeRecords);

        return toCamelCase({
            ...feedRecord,
            episode_count: episodeRecords.length,
            unplayed_count: episodeRecords.filter((e) => !e.played).length,
        });
    },

    rename_podcast_feed: async (args) => {
        const feedId = args.feedId as string;
        const newTitle = args.newTitle as string;
        if (!feedId || !newTitle) return;
        await db.renamePodcastFeed(feedId, newTitle);
    },

    get_podcast_episodes: async (args) => {
        const feedId = (args.feedId as string | null | undefined) ?? null;
        const includePlayed = (args.includePlayed as boolean | undefined) ?? true;
        const episodes = await db.getPodcastEpisodes({ feedId, includePlayed });
        return toCamelCase(episodes);
    },

    mark_episode_played: async (args) => {
        const episodeId = args.episodeId as string;
        const played = (args.played as boolean | undefined) ?? true;
        if (!episodeId) return;
        await db.markPodcastEpisodePlayed(episodeId, played);
    },

    update_episode_position: async (args) => {
        const episodeId = args.episodeId as string;
        const position = args.position as number;
        if (!episodeId) return;
        await db.updatePodcastEpisodePosition(episodeId, position);
    },

    get_episode_position: async (args) => {
        const episodeId = args.episodeId as string;
        if (!episodeId) return 0;
        return db.getPodcastEpisodePosition(episodeId);
    },

    read_document_file: async (args) => {
        // In browser mode, return the file from IndexedDB if stored.
        // Contract parity with the Tauri command: resolves to raw bytes
        // (Uint8Array), never base64 (design D1 of optimize-performance-hotspots).
        const filePath = args.filePath as string;
        const blobToBytes = async (blob: Blob): Promise<Uint8Array> =>
            new Uint8Array(await blob.arrayBuffer());

        // If it's a browser-file:// path, try to find it in the file store first (IndexedDB)
        if (filePath.startsWith('browser-file://')) {
            // Workaround: We will use the file content from the browserFileStore if it's still in memory (session),
            // otherwise falling back to IndexedDB would require a query.

            const file = getBrowserFile(filePath);
            if (file) {
                return await blobToBytes(file);
            }

            // If not in memory (page refresh), try IndexedDB by path first, then by filename
            let storedFile = await db.getFile(filePath);
            console.error('[Browser] IndexedDB lookup by path result:', storedFile ? `found (${storedFile.blob?.size} bytes)` : 'not found');

            // If not found by path, try by filename (for files stored before path-based storage)
            if (!storedFile) {
                const filename = filePath.split('/').pop() || '';
                storedFile = await db.getFileByName(filename);
                console.error('[Browser] IndexedDB lookup by filename result:', storedFile ? `found (${storedFile.blob?.size} bytes)` : 'not found');
            }

            if (storedFile) {
                try {
                    return await blobToBytes(storedFile.blob);
                } catch (error) {
                    console.warn('[Browser] Failed to read file blob, deleting corrupted entry:', error);
                    await db.deleteFile(storedFile.id);
                    throw error;
                }
            }
        }

        // browser-fetched:// path: only IndexedDB (no in-memory store).
        if (filePath.startsWith('browser-fetched://')) {
            const storedFile = await db.getFile(filePath);
            if (storedFile) {
                try {
                    return await blobToBytes(storedFile.blob);
                } catch (error) {
                    console.warn('[Browser] Failed to read fetched file blob, deleting corrupted entry:', error);
                    await db.deleteFile(storedFile.id);
                    throw error;
                }
            }
        }

        console.warn('[Browser] read_document_file file not found:', filePath);
        return new Uint8Array(0);
    },

    get_extracts: async (args) => {
        const documentId = args.documentId as string | undefined;
        const extracts = documentId
            ? await db.getExtractsByDocument(documentId)
            : await db.getAllExtracts();
        return toCamelCase(extracts);
    },

    get_extract: async (args) => {
        const id = args.id as string;
        const extract = await db.getExtract(id);
        return extract ? toCamelCase(extract) : null;
    },

    create_extract: async (args) => {
        const extract = await db.createExtract({
            document_id: args.documentId as string,
            content: args.content as string,
            html_content: args.htmlContent as string | undefined,
            source_url: args.sourceUrl as string | undefined,
            notes: args.note as string | undefined,
            tags: args.tags as string[] | undefined,
            category: args.category as string | undefined,
            highlight_color: args.color as string | undefined,
            selection_context: args.selectionContext as Record<string, unknown> | undefined,
            page_number: args.pageNumber as number | undefined,
        });
        appendDailyNoteLink({ type: "extract", id: extract.id, title: extract.content?.slice(0, 80) || "Extract" });
        return toCamelCase(extract);
    },

    update_extract: async (args) => {
        const id = args.id as string;
        const extract = await db.updateExtract(id, {
            content: args.content as string | undefined,
            html_content: args.htmlContent as string | undefined,
            source_url: args.sourceUrl as string | undefined,
            notes: args.note as string | undefined,
            tags: args.tags as string[] | undefined,
            category: args.category as string | undefined,
            highlight_color: args.color as string | undefined,
            selection_context: args.selectionContext as Record<string, unknown> | undefined,
        });
        return toCamelCase(extract);
    },

    set_extract_priority: async (args) => {
        const id = args.id as string;
        const rawSlider = Number(args.priorityScore ?? args.priority_score ?? 0);
        const slider = Math.max(0, Math.min(100, Math.round(rawSlider)));
        await db.updateExtract(id, {
            priority_score: slider,
            priority_slider: slider,
        });
        return null;
    },

    update_pdf_annotation: async (args) => toCamelCase(
        await db.updatePdfAnnotation(args.patch as Parameters<typeof db.updatePdfAnnotation>[0]),
    ),

    delete_extract: async (args) => {
        const id = args.id as string;
        await db.deleteExtract(id);
        return null;
    },

    // Learning item commands
    get_learning_items: async (args) => {
        const documentId = args.documentId as string;
        const items = await db.getLearningItemsByDocument(documentId);
        return toCamelCase(items);
    },

    get_all_learning_items: async () => {
        const items = await db.getAllLearningItems();
        return toCamelCase(items);
    },

    // ── Bounded agent reads (Learning Agent parity with the Tauri commands) ──
    // These return snake_case records because the agent environment consumes
    // the same shape as the Rust backend (`document_id`, `cloze_text`, …).
    search_learning_items_bounded: async (args) => {
        const query = String(args.query ?? "").trim().toLowerCase();
        const documentIds = (args.documentIds ?? args.document_ids) as string[] | undefined;
        const limit = Math.max(1, Math.min(100, Number(args.limit ?? 20)));
        const items = await db.getAllLearningItems();
        return items
            .filter((item) => {
                if (documentIds && documentIds.length > 0) {
                    if (!item.document_id || !documentIds.includes(item.document_id)) return false;
                }
                if (!query) return true;
                return [item.question, item.answer, item.cloze_text].some((value) =>
                    (value ?? "").toLowerCase().includes(query)
                );
            })
            .slice(0, limit);
    },

    get_due_learning_items_bounded: async (args) => {
        const limit = Math.max(1, Math.min(100, Number(args.limit ?? 20)));
        const items = await db.getDueLearningItems();
        return items.slice(0, limit);
    },

    get_recent_extracts_bounded: async (args) => {
        const documentIds = (args.documentIds ?? args.document_ids) as string[] | undefined;
        const limit = Math.max(1, Math.min(100, Number(args.limit ?? 10)));
        const extracts = await db.getAllExtracts();
        return extracts
            .filter((extract) =>
                documentIds && documentIds.length > 0
                    ? documentIds.includes(extract.document_id)
                    : true
            )
            .sort((a, b) => (a.date_modified < b.date_modified ? 1 : -1))
            .slice(0, limit);
    },

    get_learning_items_by_acceptance_key: async (args) => {
        const acceptanceId = String(args.acceptanceId ?? args.acceptance_id ?? "");
        if (!acceptanceId) return [];
        const items = await db.getAllLearningItems();
        return items.filter((item) => item.acceptance_id === acceptanceId);
    },

    get_learning_item: async (args) => {
        const itemId = args.itemId as string;
        const item = await db.getLearningItem(itemId);
        return item ? toCamelCase(item) : null;
    },

    create_learning_item: async (args) => {
        const question = args.question as string;
        const acceptanceId = (args.acceptanceId ?? args.acceptance_id) as string | undefined;
        const proposalId = (args.proposalId ?? args.proposal_id) as string | undefined;
        const savedCandidate = acceptanceId && proposalId ? await db.getLearningItemByAcceptanceKey(acceptanceId, proposalId) : null;
        const allowDuplicate = Boolean(args.allowDuplicate ?? args.allow_duplicate) || Boolean(savedCandidate);
        if (!allowDuplicate) {
            const allItems = await db.getAllLearningItems();
            const topMatch = allItems
                .map((item) => ({ item, similarity: jaccardSimilarity(question, item.question || "") }))
                .sort((a, b) => b.similarity - a.similarity)[0];
            if (topMatch && topMatch.similarity >= 0.85) {
                throw new Error(
                    `Potential duplicate detected (${Math.round(topMatch.similarity * 100)}%): ${topMatch.item.id}`
                );
            }
        }

        const itemType = String(args.itemType ?? args.item_type).toLowerCase();
        if (!["basic", "qa", "cloze", "flashcard"].includes(itemType)) throw new Error("Unsupported card type");
        const item = await db.createLearningItem({
            extract_id: (args.extractId ?? args.extract_id) as string | undefined,
            document_id: (args.documentId ?? args.document_id) as string | undefined,
            item_type: itemType,
            question,
            answer: args.answer as string | undefined,
            cloze_text: (args.clozeText ?? args.cloze_text) as string | undefined,
            tags: (args.tags ?? args.tag_list) as string[] | undefined,
            image_asset_ids: (args.imageAssetIds ?? args.image_asset_ids) as string[] | undefined,
            interaction_metadata: (args.interactionMetadata ?? args.interaction_metadata) as Record<string, unknown> | undefined,
            // Extract linkage is the primary provenance; the serialized
            // reference only anchors extract-less cards (mirrors the Rust path).
            source_reference: (args.extractId ?? args.extract_id)
                ? undefined
                : ((args.sourceReference ?? args.source_reference) as string | undefined),
            acceptance_id: acceptanceId,
            proposal_id: proposalId,
        }, { documentRevision: (args.sourceRevision ?? args.source_revision) as string | undefined,
            extractRevision: (args.extractRevision ?? args.extract_revision) as string | undefined });
        const prerequisiteIds = (args.prerequisiteItemIds || args.prerequisite_item_ids) as string[] | undefined;
        if (Array.isArray(prerequisiteIds) && prerequisiteIds.length > 0) {
            const prereqMap = readPrerequisites();
            prereqMap[item.id] = prerequisiteIds;
            writePrerequisites(prereqMap);
        }
        appendDailyNoteLink({ type: "learning_item", id: item.id, title: item.question });
        return toCamelCase(item);
    },

    create_learning_items_batch: async (args) => {
        const inputs = (args.items ?? args.inputs) as Array<Record<string, unknown>>;
        if (!Array.isArray(inputs)) throw new Error("Cards must be an array");
        const records = inputs.map((input) => {
            const itemType = String(input.itemType ?? input.item_type).toLowerCase();
            if (!["basic", "qa", "cloze", "flashcard"].includes(itemType)) throw new Error("Unsupported card type");
            return {
                extract_id: (input.extractId ?? input.extract_id) as string | undefined,
                document_id: (input.documentId ?? input.document_id) as string | undefined,
                item_type: itemType, question: String(input.question ?? ""), answer: input.answer as string | undefined,
                cloze_text: (input.clozeText ?? input.cloze_text) as string | undefined,
                tags: (input.tags ?? input.tag_list) as string[] | undefined,
                image_asset_ids: (input.imageAssetIds ?? input.image_asset_ids) as string[] | undefined,
                interaction_metadata: (input.interactionMetadata ?? input.interaction_metadata) as Record<string, unknown> | undefined,
                source_reference: (input.sourceReference ?? input.source_reference) as string | undefined,
                acceptance_id: (input.acceptanceId ?? input.acceptance_id) as string | undefined,
                proposal_id: (input.proposalId ?? input.proposal_id) as string | undefined,
            };
        });
        const results = await db.createLearningItemsAtomic(records, inputs.map((input) => ({
            documentRevision: (input.sourceRevision ?? input.source_revision) as string | undefined,
            extractRevision: (input.extractRevision ?? input.extract_revision) as string | undefined,
        })));
        for (const item of results) appendDailyNoteLink({ type: "learning_item", id: item.id, title: item.question });
        return results.map(toCamelCase);
    },

    check_semantic_duplicate_candidates: async (args) => {
        const question = String(args.question ?? "");
        const limit = Math.max(1, Number(args.limit ?? 5));
        const allItems = await db.getAllLearningItems();
        const candidates = allItems
            .map((item) => ({
                id: item.id,
                question: item.question,
                similarity: jaccardSimilarity(question, item.question || ""),
            }))
            .filter((candidate) => candidate.similarity >= 0.6)
            .sort((a, b) => b.similarity - a.similarity)
            .slice(0, limit);
        return candidates;
    },

    update_learning_item: async (args) => {
        const id = args.id as string;
        const item = await db.updateLearningItem(id, args as Partial<db.LearningItem>);
        return toCamelCase(item);
    },

    update_learning_item_priority: async (args) => {
        const id = args.id as string;
        const slider = Math.max(0, Math.min(100, Math.round(Number(args.slider ?? 0))));
        const item = await db.updateLearningItem(id, {
            priority_slider: slider,
            priority_score: slider,
            priority_explicitly_set: true,
        });
        return toCamelCase(item);
    },

    update_learning_item_content_with_version: async (args) => {
        const itemId = (args.itemId ?? args.item_id) as string;
        const existing = await db.getLearningItem(itemId);
        if (!existing) {
            throw new Error(`Learning item ${itemId} not found`);
        }

        const allVersions = readBrowserCardVersions();
        const entry: BrowserCardVersionEntry = {
            version_id: crypto.randomUUID(),
            item_id: itemId,
            timestamp: new Date().toISOString(),
            reason: (args.reason as string | undefined) ?? undefined,
            question: existing.question,
            answer: existing.answer,
            cloze_text: existing.cloze_text,
            cloze_ranges: existing.cloze_ranges,
            tags: existing.tags ? [...existing.tags] : undefined,
        };
        allVersions[itemId] = [entry, ...(allVersions[itemId] ?? [])];
        writeBrowserCardVersions(allVersions);

        const clozeRanges = args.clozeRanges ?? args.cloze_ranges;
        const tags = args.tags;

        const updated = await db.updateLearningItem(itemId, {
            question: args.question as string,
            // Omitted values keep their stored columns (same semantics as the
            // Rust direct-write path).
            ...(args.answer !== undefined ? { answer: args.answer as string } : {}),
            ...(args.clozeText !== undefined || args.cloze_text !== undefined
                ? { cloze_text: (args.clozeText ?? args.cloze_text) as string }
                : {}),
            ...(clozeRanges !== undefined ? { cloze_ranges: clozeRanges as [number, number][] } : {}),
            ...(tags !== undefined ? { tags: tags as string[] } : {}),
            date_modified: new Date().toISOString(),
        });
        return toCamelCase(updated);
    },

    update_learning_item_tags: async (args) => {
        const itemId = args.itemId as string;
        const existing = await db.getLearningItem(itemId);
        if (!existing) {
            throw new Error(`Learning item ${itemId} not found`);
        }
        const updated = await db.updateLearningItem(itemId, {
            tags: (args.tags || []) as string[],
            ...(args.interactionMetadata !== undefined || args.interaction_metadata !== undefined
                ? { interaction_metadata: (args.interactionMetadata ?? args.interaction_metadata) as Record<string, unknown> }
                : {}),
            date_modified: new Date().toISOString(),
        });
        return toCamelCase(updated);
    },

    get_learning_item_versions: async (args) => {
        const itemId = args.itemId as string;
        const versions = readBrowserCardVersions()[itemId] ?? [];
        return versions;
    },

    set_learning_item_prerequisites: async (args) => {
        const itemId = args.itemId as string;
        const prerequisiteItemIds = (args.prerequisiteItemIds || []) as string[];
        const prereqMap = readPrerequisites();
        prereqMap[itemId] = prerequisiteItemIds;
        writePrerequisites(prereqMap);
        return null;
    },

    get_learning_item_prerequisites: async (args) => {
        const itemId = args.itemId as string;
        return readPrerequisites()[itemId] ?? [];
    },

    get_daily_note_links: async (args) => {
        const requestedDate = (args.date as string | undefined) || new Date().toISOString().slice(0, 10);
        const all = (() => {
            try {
                return JSON.parse(localStorage.getItem(DAILY_NOTE_LINKS_KEY) || "{}");
            } catch {
                return {};
            }
        })() as Record<string, Array<Record<string, unknown>>>;
        return all[requestedDate] || [];
    },

    revert_learning_item_version: async (args) => {
        const itemId = (args.itemId ?? args.item_id) as string;
        const versionId = (args.versionId ?? args.version_id) as string;
        const versions = readBrowserCardVersions()[itemId] ?? [];
        const selected = versions.find((version) => version.version_id === versionId);
        if (!selected) {
            throw new Error(`Version ${versionId} not found`);
        }
        const patch: Partial<db.LearningItem> = {
            question: selected.question,
            date_modified: new Date().toISOString(),
        };
        if (selected.answer !== undefined) {
            patch.answer = selected.answer;
        }
        if (selected.cloze_text !== undefined) {
            patch.cloze_text = selected.cloze_text;
        }
        if (selected.cloze_ranges !== undefined) {
            patch.cloze_ranges = selected.cloze_ranges;
        }
        if (selected.tags !== undefined) {
            patch.tags = selected.tags;
        }
        const updated = await db.updateLearningItem(itemId, patch);
        return toCamelCase(updated);
    },

    export_mnemosyne: async () => {
        const allItems = await db.getAllLearningItems();
        const lines = ["# Mnemosyne Export"];
        for (const item of allItems) {
            lines.push(`${(item.question || "").replaceAll("\n", " ")}\t${(item.answer || "").replaceAll("\n", " ")}`);
        }
        const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `plethora-mnemosyne-${new Date().toISOString().slice(0, 10)}.txt`;
        anchor.click();
        URL.revokeObjectURL(url);
        return anchor.download;
    },

    delete_learning_item: async (args) => {
        const id = (args.itemId ?? args.id) as string;
        await db.deleteLearningItem(id);
        return null;
    },

    bulk_delete_items: async (args) => {
        const itemIds = Array.isArray(args?.itemIds) ? (args.itemIds as string[]) : [];
        const succeeded: string[] = [];
        const failed: string[] = [];
        const errors: string[] = [];
        for (const id of itemIds) {
            try {
                const learningItem = await db.getLearningItem(id);
                if (learningItem) {
                    await db.deleteLearningItem(id);
                    succeeded.push(id);
                    continue;
                }
                const extract = await db.getExtract(id);
                if (extract) {
                    await db.deleteExtract(id);
                    succeeded.push(id);
                    continue;
                }
                const doc = await db.getDocument(id);
                if (doc) {
                    await db.deleteDocument(id);
                    succeeded.push(id);
                    continue;
                }
                failed.push(id);
                errors.push(`${id}: Queue item ${id} not found`);
            } catch (err) {
                failed.push(id);
                errors.push(`${id}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        return { succeeded, failed, errors };
    },

    get_queue: async (args) => {
        const collectionId = args?.collectionId as string | undefined;
        const strict = args.orderingMode === "strict_manual";
        const inScope = (row: { collection_id?: string }) =>
            !strict || !collectionId || isInBrowserCollection(row, collectionId);
        const docs = (await db.getDocuments()).filter((doc) =>
            !doc.is_archived && (!strict || !doc.is_dismissed) && inScope(doc),
        );
        const activeDocIds = new Set(docs.map((doc) => doc.id));
        const dueExtracts = await db.getDueExtracts();
        const dueLearningItems = await db.getDueLearningItems();

        // Convert to queue item format expected by the frontend
        const items: BrowserQueueRow[] = [];

        for (const doc of docs) {
            if (doc.is_dismissed) continue;
            items.push({
                id: doc.id,
                document_id: doc.id,
                document_title: doc.title || 'Untitled',
                document_file_type: doc.file_type,
                item_type: 'document',
                priority_rating: doc.priority_rating,
                priority_slider: doc.priority_slider,
                priority_display_slider: priorityReadback(doc.priority_slider, doc.priority_rating, doc.priority_explicitly_set),
                priority_explicitly_set: doc.priority_explicitly_set === true || doc.priority_explicitly_set === 1,
                priority_score: doc.priority_score,
                entity_id: doc.id,
                priority: doc.priority_score ?? 50,
                due_date: doc.next_reading_date,
                estimated_time: 10,
                tags: doc.tags || [],
                category: doc.category,
                progress: doc.current_scroll_percent ?? 0,
            });
        }

        for (const ext of dueExtracts) {
            if (!activeDocIds.has(ext.document_id) || !inScope(ext) || (strict && ext.is_dismissed)) {
                continue;
            }
            const doc = await db.getDocument(ext.document_id);
            items.push({
                id: ext.id,
                document_id: ext.document_id,
                document_title: doc?.title || 'Unknown',
                document_file_type: doc?.file_type,
                extract_id: ext.id,
                item_type: 'extract',
                priority_slider: ext.priority_slider ?? null,
                priority_display_slider: extractPriorityReadback(ext, doc),
                priority_explicitly_set: ext.priority_slider != null,
                priority_score: ext.priority_score,
                entity_id: ext.id,
                priority: 50,
                due_date: ext.next_review_date,
                estimated_time: 5,
                tags: ext.tags || [],
                category: ext.category,
                progress: 0,
            });
        }

        items.push(...await browserVideoQueueItems(collectionId));

        for (const item of dueLearningItems) {
            if (!inScope(item) || (strict && item.is_suspended) || (item.document_id && !activeDocIds.has(item.document_id))) {
                continue;
            }
            const doc = item.document_id ? await db.getDocument(item.document_id) : null;
            items.push({
                id: item.id,
                document_id: item.document_id || '',
                document_title: doc?.title || 'Unknown',
                document_file_type: doc?.file_type,
                extract_id: item.extract_id,
                learning_item_id: item.id,
                question: item.question,
                answer: item.answer,
                cloze_text: item.cloze_text,
                item_type: 'learning-item',
                priority_slider: item.priority_slider ?? 50,
                priority_display_slider: priorityReadback(item.priority_slider, undefined, item.priority_explicitly_set),
                priority_explicitly_set: item.priority_explicitly_set ?? false,
                priority_score: item.priority_score,
                entity_id: item.id,
                priority: 50,
                due_date: item.due_date,
                estimated_time: 2,
                tags: item.tags || [],
                category: undefined,
                progress: 0,
            });
        }

        // Note: snake_case for queue items as expected by API
        return orderBrowserQueue(items, args.orderingMode);
    },

    get_due_documents_only: async (args) => {
        const collectionId = args.collectionId as string | undefined;
        const strict = args.orderingMode === "strict_manual";
        const docs = (await db.getDocuments()).filter((doc) =>
            !strict || !collectionId || isInBrowserCollection(doc, collectionId),
        );
        const now = new Date().toISOString();
        
        // Smart filtering:
        // 1. Include items that are due (next_reading_date <= now)
        // 2. Include new items (no next_reading_date)
        // 3. Exclude items viewed in this session (unless overdue by > 1 day)
        
        const SMART_FILTER = true; // Can be made configurable
        const RECENT_VIEW_EXCLUDE_COUNT = 5; // Exclude last 5 viewed items
        
        const recentlyViewed = SMART_FILTER 
            ? new Set(getRecentlyViewedIds(RECENT_VIEW_EXCLUDE_COUNT))
            : new Set<string>();
        
        const { readQueueEligibility } = await import("./readingContinuation/offerPreview");
        const readingDates = await readQueueEligibility(await db.openDatabase(), Date.parse(now));
        const dueDocs = docs.filter((doc) => {
            const migrated = readingDates.get(doc.id);
            if (migrated) return migrated.ready;
            if (doc.is_archived || doc.is_dismissed) return false;
            const isNew = !doc.next_reading_date;
            const isDue = doc.next_reading_date && doc.next_reading_date <= now;
            
            if (!isNew && !isDue) {
                return false; // Not due and not new
            }
            
            // Check if recently viewed (unless overdue by more than 1 day)
            if (SMART_FILTER && recentlyViewed.has(doc.id)) {
                const isOverdue = doc.next_reading_date && 
                    (new Date(now).getTime() - new Date(doc.next_reading_date).getTime()) > (24 * 60 * 60 * 1000);
                if (!isOverdue) {
                    return false; // Skip recently viewed, not overdue items
                }
            }
            
            return true;
        });
        
        // Sort by priority (higher priority first), then by due date
        const sortedDocs = dueDocs.sort((a, b) => {
            // Priority slider: higher = more urgent
            const priorityA = a.priority_slider ?? 50;
            const priorityB = b.priority_slider ?? 50;
            if (priorityA !== priorityB) {
                return priorityB - priorityA; // Descending priority
            }
            
            // Then by due date (earlier = more urgent)
            const dueA = a.next_reading_date || '9999-12-31';
            const dueB = b.next_reading_date || '9999-12-31';
            return dueA.localeCompare(dueB);
        });
        
        const items = sortedDocs.map((doc) => ({
            id: doc.id,
            document_id: doc.id,
            document_title: doc.title || 'Untitled',
            document_file_type: doc.file_type,
            item_type: 'document',
            priority_rating: doc.priority_rating,
            priority_slider: doc.priority_slider,
            priority_display_slider: priorityReadback(doc.priority_slider, doc.priority_rating, doc.priority_explicitly_set),
            priority_explicitly_set: doc.priority_explicitly_set === true || doc.priority_explicitly_set === 1,
            priority_score: doc.priority_score,
            entity_id: doc.id,
            priority: doc.priority_score ?? 50,
            due_date: effectiveQueueReadingDate(doc, readingDates.get(doc.id)),
            estimated_time: 10,
            tags: doc.tags || [],
            category: doc.category,
            progress: doc.current_scroll_percent ?? 0,
        }));
        return orderBrowserQueue(items, args.orderingMode);
    },

    get_due_queue_items: async (args) => {
        const collectionId = args?.collectionId as string | undefined;
        const strict = args.orderingMode === "strict_manual";
        const inScope = (row: { collection_id?: string }) =>
            !strict || !collectionId || isInBrowserCollection(row, collectionId);
        const docs = (await db.getDocuments()).filter(inScope);
        // Retain legacy parent filtering for extracts/cards. The document
        // branch uses its own authoritative lifecycle state after cutover.
        const activeDocIds = new Set(docs.filter(
            (doc) => !doc.is_archived && (!strict || !doc.is_dismissed),
        ).map((doc) => doc.id));
        const now = new Date().toISOString();
        const { readQueueEligibility } = await import("./readingContinuation/offerPreview");
        const readingDates = await readQueueEligibility(await db.openDatabase(), Date.parse(now));
        const dueDocs = docs.filter((doc) => {
            const migrated = readingDates.get(doc.id);
            return migrated ? migrated.ready : !doc.is_archived && !doc.is_dismissed && (!doc.next_reading_date || doc.next_reading_date <= now);
        });
        const dueExtracts = await db.getDueExtracts();
        const dueLearningItems = await db.getDueLearningItems();

        const items: BrowserQueueRow[] = [];

        for (const doc of dueDocs) {
            items.push({
                id: doc.id,
                document_id: doc.id,
                document_title: doc.title || 'Untitled',
                document_file_type: doc.file_type,
                item_type: 'document',
                priority_rating: doc.priority_rating,
                priority_slider: doc.priority_slider,
                priority_display_slider: priorityReadback(doc.priority_slider, doc.priority_rating, doc.priority_explicitly_set),
                priority_explicitly_set: doc.priority_explicitly_set === true || doc.priority_explicitly_set === 1,
                priority_score: doc.priority_score,
                entity_id: doc.id,
                priority: doc.priority_score ?? 50,
                due_date: effectiveQueueReadingDate(doc, readingDates.get(doc.id)),
                estimated_time: 10,
                tags: doc.tags || [],
                category: doc.category,
                progress: doc.current_scroll_percent ?? 0,
            });
        }

        for (const ext of dueExtracts) {
            if (!activeDocIds.has(ext.document_id) || !inScope(ext) || (strict && ext.is_dismissed)) {
                continue;
            }
            const doc = await db.getDocument(ext.document_id);
            items.push({
                id: ext.id,
                document_id: ext.document_id,
                document_title: doc?.title || 'Unknown',
                document_file_type: doc?.file_type,
                extract_id: ext.id,
                item_type: 'extract',
                priority_slider: ext.priority_slider ?? null,
                priority_display_slider: extractPriorityReadback(ext, doc),
                priority_explicitly_set: ext.priority_slider != null,
                priority_score: ext.priority_score,
                entity_id: ext.id,
                priority: 50,
                due_date: ext.next_review_date,
                estimated_time: 5,
                tags: ext.tags || [],
                category: ext.category,
                progress: 0,
            });
        }

        items.push(...await browserVideoQueueItems(collectionId));

        for (const item of dueLearningItems) {
            if (!inScope(item) || (strict && item.is_suspended) || (item.document_id && !activeDocIds.has(item.document_id))) {
                continue;
            }
            const doc = item.document_id ? await db.getDocument(item.document_id) : null;
            items.push({
                id: item.id,
                document_id: item.document_id || '',
                document_title: doc?.title || 'Unknown',
                document_file_type: doc?.file_type,
                extract_id: item.extract_id,
                learning_item_id: item.id,
                question: item.question,
                answer: item.answer,
                cloze_text: item.cloze_text,
                item_type: 'learning-item',
                priority_slider: item.priority_slider ?? 50,
                priority_display_slider: priorityReadback(item.priority_slider, undefined, item.priority_explicitly_set),
                priority_explicitly_set: item.priority_explicitly_set ?? false,
                priority_score: item.priority_score,
                entity_id: item.id,
                priority: 50,
                due_date: item.due_date,
                estimated_time: 2,
                tags: item.tags || [],
                category: undefined,
                progress: 0,
            });
        }

        return orderBrowserQueue(items, args.orderingMode);
    },

    get_next_queue_item: async (args) => {
        const items = await commandHandlers.get_queue(args) as BrowserQueueRow[];
        const first = items[0] ?? null;
        if (first && first.item_type === "document" && args?.orderingMode !== "strict_manual") {
            const { activeWritableOwner } = await import("./readingContinuation/storage");
            const { readOfferPreviewDetails } = await import("./readingContinuation/offerPreview");
            const { canonicalReadingScope } = await import("./readingContinuation/queueScope");
            const connection = await db.openDatabase();
            const owner = await activeWritableOwner(connection);
            if (owner) {
                const collectionId = args?.collectionId as string | undefined;
                const scope = canonicalReadingScope({
                    collections: collectionId ? [collectionId] : null,
                });
                const members = new Set<string>(
                    items.filter((it) => it.item_type === "document").map((it) => String(it.document_id))
                );
                const preview = await readOfferPreviewDetails(
                    connection,
                    { owner, scope, members, seen: new Set(), failed: new Set() },
                    Date.now(),
                    1
                );
                const winnerId = preview?.ids[0];
                if (winnerId) {
                    return items.find((it) => it.item_type === "document" && it.document_id === winnerId) ?? first;
                }
            }
        }
        return first;
    },

    get_queue_items: async (args) => {
        const items = await commandHandlers.get_queue(args) as BrowserQueueRow[];
        return items.slice(0, Math.max(0, Number(args.count ?? 10)));
    },

    get_queued_items: async (args) => {
        const items = await commandHandlers.get_queue(args) as BrowserQueueRow[];
        return items.filter((item) => item.item_type === "document" || item.item_type === "learning-item");
    },

    get_queue_with_playlist_intersperse: async (args) => commandHandlers.get_queue(args),

    get_queue_stats: async () => {
        const docs = (await db.getDocuments()).filter((doc) => !doc.is_archived);
        const activeDocIds = new Set(docs.map((doc) => doc.id));
        const now = new Date().toISOString();
        const { readQueueEligibility } = await import("./readingContinuation/offerPreview");
        const readingDates = await readQueueEligibility(await db.openDatabase(), Date.parse(now));
        const dueDocs = docs.filter((doc) => {
            const migrated = readingDates.get(doc.id);
            return migrated
                ? migrated.ready
                : !doc.is_dismissed && (!doc.next_reading_date || doc.next_reading_date <= now);
        });
        const dueExtracts = (await db.getDueExtracts()).filter((ext) => activeDocIds.has(ext.document_id));
        const dueLearningItems = (await db.getDueLearningItems()).filter(
            (item) => !item.document_id || activeDocIds.has(item.document_id)
        );
        return {
            total_items: docs.filter(doc => !doc.is_dismissed).length + dueExtracts.length + dueLearningItems.length,
            due_today: dueDocs.length + dueExtracts.length + dueLearningItems.length,
            overdue: 0,
            new_items: 0,
            learning_items: dueLearningItems.length,
            review_items: dueExtracts.length,
            total_estimated_time: (dueDocs.length * 10) + (dueExtracts.length * 5) + (dueLearningItems.length * 2),
            suspended: 0,
        };
    },

    get_reviewable_extracts: async (args) => {
        const collectionId = args.collectionId as string | undefined;
        const now = new Date().toISOString();
        return (await db.getAllExtracts()).filter((extract) =>
            !extract.is_dismissed &&
            (!extract.next_review_date || extract.next_review_date <= now) &&
            (!collectionId || isInBrowserCollection(extract, collectionId)),
        );
    },

    get_due_items: async (args) => {
        const collectionId = args.collectionId as string | undefined;
        const items = await db.getDueLearningItems();
        const prereqMap = readPrerequisites();
        const allItems = await db.getAllLearningItems();
        const byId = new Map(allItems.map((item) => [item.id, item]));
        const filtered = items.filter((item) => {
            if (collectionId && !isInBrowserCollection(item, collectionId)) return false;
            const prereqIds = prereqMap[item.id] || [];
            return prereqIds.every((prereqId) => {
                const prereq = byId.get(prereqId);
                if (!prereq) return false;
                return (prereq.review_count || 0) > 0 && (prereq.interval || 0) >= 21;
            });
        });
        return toCamelCase(filtered);
    },

    get_review_streak: async () => {
        return {
            current_streak: 18,
            longest_streak: 24,
            last_review_date: new Date().toISOString(),
            total_reviews: 142,
        };
    },

    start_review: async () => {
        const dueItems = await db.getDueLearningItems();
        if (dueItems.length === 0) {
            return '';
        }
        return uuidv4();
    },

    restore_learning_item_state: async (args) => {
        const itemId = (args.item_id as string) || (args.itemId as string);
        const item = await db.getLearningItem(itemId);
        if (!item) throw new Error(`Learning item ${itemId} not found`);

        const updates: Partial<db.LearningItem> = {
            due_date: (args.due_date ?? args.dueDate) as string,
            interval: Number(args.interval),
            ease_factor: Number(args.ease_factor ?? args.easeFactor),
            last_review_date: (args.last_review_date ?? args.lastReviewDate) as string | undefined,
            review_count: Number(args.review_count ?? args.reviewCount),
            lapses: Number(args.lapses),
            state: args.state as db.LearningItem['state'],
            memory_state: (args.memory_state ?? args.memoryState) as db.LearningItem['memory_state'],
            difficulty: Number(args.difficulty),
        };
        const algorithmType = args.algorithm_type ?? args.algorithmType;
        const algorithmState = args.algorithm_state ?? args.algorithmState;
        if (typeof algorithmType === 'string') updates.algorithm_type = algorithmType;
        if (typeof algorithmState === 'string' || algorithmState === null) {
            updates.algorithm_state = typeof algorithmState === 'string' ? algorithmState : undefined;
        }

        const commitId = args.arena_commit_id ?? args.arenaCommitId;
        if (typeof commitId === 'string' && commitId) {
            const restored: db.LearningItem = {
                ...item,
                ...updates,
                id: itemId,
                date_modified: new Date().toISOString(),
            };
            await db.undoBrowserArenaReview(restored, `arena-commit:${commitId}`, commitId);
            return toCamelCase(restored);
        }
        const updated = await db.updateLearningItem(itemId, updates);
        return toCamelCase(updated);
    },

    submit_review: async (args) => {
        const itemId = (args.item_id as string) || (args.itemId as string);
        const rating = args.rating as number;
        const noScheduleUpdate = Boolean(args.no_schedule_update ?? args.noScheduleUpdate);
        const item = await db.getLearningItem(itemId);
        if (!item) {
            throw new Error(`Learning item ${itemId} not found`);
        }

        if (noScheduleUpdate) {
            return toCamelCase(item);
        }

        const algorithmType = normalizeSchedulerId(
            (args.algorithm as string) || item.algorithm_type || 'fsrs',
        );

        if (isClassicScheduler(algorithmType)) {
            return toCamelCase(await applySm2ReviewBrowser(item, rating, algorithmType));
        }

        if (isAdaptiveScheduler(algorithmType)) {
            return toCamelCase(await applySm18ReviewBrowser(item, rating, algorithmType));
        }

        if (isPrecisionScheduler(algorithmType)) {
            const pureM4 = Boolean(args.sm20_pure_m4 ?? args.precisionPureKernel);
            const nativeGradeRaw = args.grade;
            const nativeGrade = typeof nativeGradeRaw === 'number'
                ? Math.max(0, Math.min(5, nativeGradeRaw))
                : undefined;
            const selection = (args.arena_selection ?? args.arenaSelection) as ArenaSelection | undefined;

            if (!selection) {
                return toCamelCase(await applyPrecisionReviewBrowser(
                    item,
                    rating,
                    algorithmType,
                    pureM4,
                    nativeGrade,
                ));
            }
            if (pureM4) throw new Error('arena_unsupported: Pure M4 has no Arena choices');
            if (!selection.commit_id) throw new Error('invalid_input: Arena commit_id is required');

            const commitKey = `arena-commit:${selection.commit_id}`;
            const existingCommit = await db.getSyncState(commitKey) as { item_id?: string } | undefined;
            if (existingCommit) {
                if (existingCommit.item_id && existingCommit.item_id !== item.id) {
                    throw new Error('arena_already_committed: commit belongs to another item');
                }
                const committedItem = await db.getLearningItem(item.id);
                return toCamelCase(committedItem ?? item);
            }

            const elapsedDays = item.last_review_date
                ? Math.max(0, (Date.now() - new Date(item.last_review_date).getTime()) / 86_400_000)
                : 0;
            const collection = await loadBrowserPrecisionCollection();
            const preview = await buildBrowserArenaPreview(item, elapsedDays, collection);
            const automaticFallback = selection.preview_id === 'automatic-fallback';
            if (!automaticFallback && (selection.item_revision !== preview.item_revision
                || selection.arena_revision !== preview.arena_revision)) {
                throw new Error('arena_preview_stale: card or Arena state changed');
            }
            const grade = nativeGrade ?? (rating === 1 ? 0 : rating === 2 ? 3 : rating === 3 ? 4 : 5);
            const gradePreview = preview.grades[grade];
            let chosenInterval: number;
            if (selection.source === 'arena') {
                chosenInterval = gradePreview.recommendation.interval_days;
            } else if (selection.source === 'model') {
                const selectionModelId = normalizeArenaModelId(selection.model_id ?? '');
                const candidate = gradePreview.candidates.find(
                    (entry) => normalizeArenaModelId(entry.model_id) === selectionModelId,
                );
                if (!candidate) throw new Error('arena_invalid_model: unknown or missing model_id');
                chosenInterval = candidate.interval_days;
            } else if (selection.source === 'custom') {
                chosenInterval = Number(selection.interval_days);
                if (!Number.isFinite(chosenInterval)
                    || chosenInterval < gradePreview.custom_bounds.min_days
                    || chosenInterval > gradePreview.custom_bounds.max_days) {
                    throw new Error(`arena_invalid_interval: choose between ${gradePreview.custom_bounds.min_days} and ${gradePreview.custom_bounds.max_days} days`);
                }
            } else {
                throw new Error('arena_invalid_model: unsupported selection source');
            }

            const previousCollection = structuredClone(collection);
            const updated = await applyPrecisionReviewBrowser(
                item,
                rating,
                algorithmType,
                false,
                grade,
                chosenInterval,
                false,
                collection,
            );
            const snapshot = {
                version: 1,
                preview_schema_version: preview.schema_version,
                preview_id: selection.preview_id,
                item_revision: preview.item_revision,
                arena_revision: preview.arena_revision,
                grade,
                model_order: preview.model_order,
                recommendation: gradePreview.recommendation,
                candidates: gradePreview.candidates,
                custom_bounds: gradePreview.custom_bounds,
                selection_source: selection.source,
                selection_model_id: selection.model_id ?? null,
                chosen_interval_days: chosenInterval,
                automatic_fallback: automaticFallback,
            };
            const provenance = {
                id: selection.commit_id,
                item_id: item.id,
                rating,
                grade,
                new_due_date: updated.due_date,
                new_interval: chosenInterval,
                timestamp: new Date().toISOString(),
                schedule_source: selection.source,
                schedule_model_id: selection.model_id ?? null,
                arena_commit_id: selection.commit_id,
                arena_recommended_interval: gradePreview.recommendation.interval_days,
                arena_decision_time_ms: selection.decision_time_ms,
                arena_snapshot: JSON.stringify(snapshot),
            };
            const committed = await db.commitBrowserArenaReview(
                updated,
                commitKey,
                provenance,
                collection,
                previousCollection,
            );
            if (!committed) {
                const committedItem = await db.getLearningItem(item.id);
                return toCamelCase(committedItem ?? item);
            }
            return toCamelCase(updated);
        }

        // FSRS-7 (production default)
        const now = new Date();
        const scheduleContext = { tags: item.tags || [] };
        const weights = resolveFsrs7Weights(scheduleContext);
        const scheduleOptions = resolveFsrs7ScheduleOptions(scheduleContext);
        const elapsedDays = elapsedDaysSince(item.last_review_date, now);
        const preview = nextStatesWithElapsedDays(
            weights,
            memoryStateFromLearningItem(item),
            elapsedDays,
            scheduleOptions,
        );
        const selected = preview[ratingToFsrsKey(rating)];
        const intervalDays = selected.interval;
        const nextDue = new Date(now.getTime() + intervalDays * DAY_MS);
        const failed = rating === 1;
        const nextState = failed
            ? 'relearning'
            : intervalDays >= 1
                ? 'review'
                : item.state === 'new'
                    ? 'learning'
                    : item.state;

        const updatedItem = await db.updateLearningItem(item.id, {
            due_date: nextDue.toISOString(),
            interval: intervalDays,
            last_review_date: now.toISOString(),
            review_count: (item.review_count || 0) + 1,
            lapses: failed ? (item.lapses || 0) + 1 : item.lapses || 0,
            state: nextState,
            memory_state: {
                stability: selected.memory.stability,
                stability_fast: selected.memory.stability_fast,
                difficulty: selected.memory.difficulty,
            },
            difficulty: selected.memory.difficulty,
            algorithm_type: algorithmType,
        });

        return toCamelCase(updatedItem);
    },

    preview_review_intervals: async (args) => {
        const itemId = (args.item_id as string) || (args.itemId as string);
        const item = await db.getLearningItem(itemId);
        if (!item) {
            throw new Error(`Learning item ${itemId} not found`);
        }

        const algorithmType = normalizeSchedulerId(
            (args.algorithm as string) || item.algorithm_type || 'fsrs',
        );

        // Adaptive preview
        if (isAdaptiveScheduler(algorithmType)) {
            const now = new Date();
            let elapsedDays = 0;
            if (item.last_review_date) {
                elapsedDays = (now.getTime() - new Date(item.last_review_date).getTime()) / (86400 * 1000);
            }
            const previewIntervals: Record<string, number> = {};
            const ratings: Array<[string, number]> = [
                ['again', 0],
                ['hard', 1],
                ['good', 2],
                ['easy', 3],
            ];
            for (const [name, rating] of ratings) {
                const state = parseAdaptiveState(item.algorithm_state);
                const grade = ratingToAdaptiveGrade(rating);
                const result = adaptiveReview(state, grade, elapsedDays);
                previewIntervals[name] = result.new_interval;
            }
            return previewIntervals;
        }

        if (isPrecisionScheduler(algorithmType)) {
            const now = new Date();
            let elapsedDays = 0;
            if (item.last_review_date) {
                elapsedDays = (now.getTime() - new Date(item.last_review_date).getTime()) / (86400 * 1000);
            }
            const pureM4 = Boolean(args.sm20_pure_m4 ?? args.precisionPureKernel);
            const collection = await loadBrowserPrecisionCollection();
            const today = currentDayFromCe(now);
            const state = parsePrecisionState(item.algorithm_state);
            const intervals = precisionPreviewIntervals(state, elapsedDays, pureM4, collection, today);
            const gradeResults = precisionPreviewGradeResults(state, elapsedDays, pureM4, collection, today);
            return {
                ...intervals,
                grade_intervals: gradeResults.map((result) => result.interval_days),
                arena: pureM4 ? undefined : await buildBrowserArenaPreview(item, elapsedDays, collection),
            };
        }

        const now = new Date();
        const scheduleContext = { tags: item.tags || [] };
        const weights = resolveFsrs7Weights(scheduleContext);
        const scheduleOptions = resolveFsrs7ScheduleOptions(scheduleContext);
        const elapsedDays = elapsedDaysSince(item.last_review_date, now);
        const preview = nextStatesWithElapsedDays(
            weights,
            memoryStateFromLearningItem(item),
            elapsedDays,
            scheduleOptions,
        );

        return {
            again: preview.again.interval,
            hard: preview.hard.interval,
            good: preview.good.interval,
            easy: preview.easy.interval,
        };
    },

    // Document/Extract rating commands (FSRS scheduling for browser)
    rate_document: async (args) => {
        const request = args.request as { document_id: string; rating: number; time_taken?: number };
        const readingCtx = await readerContext(await db.openDatabase(), request.document_id);
        if (readingCtx) {
            throw new Error(
                "Document rating is retired for migrated documents; use submit_reading_stop.",
            );
        }
        const doc = await db.getDocument(request.document_id);
        if (!doc) {
            throw new Error(`Document ${request.document_id} not found`);
        }

        const now = new Date();
        const weights = resolveFsrs7Weights();
        const scheduleOptions = resolveFsrs7ScheduleOptions();
        const elapsedDays = elapsedDaysSince(doc.date_last_reviewed, now);
        const preview = nextStatesWithElapsedDays(
            weights,
            memoryStateFromDocument(doc),
            elapsedDays,
            scheduleOptions,
        );
        const selected = preview[ratingToFsrsKey(request.rating)];

        // Calculate base interval from FSRS-7
        let intervalDays = selected.interval;
        const intervalModifier = (doc as { interval_modifier?: number }).interval_modifier;
        if (
            typeof intervalModifier === "number" &&
            Number.isFinite(intervalModifier) &&
            intervalModifier > 0
        ) {
            intervalDays *= intervalModifier;
        }
        
        // Apply bounds for "Hard" rating (rating = 2)
        if (request.rating === 2) {
            intervalDays = applyHardRatingBound(intervalDays, doc.priority_slider);
        }
        
        // Apply priority multiplier
        intervalDays = applyPriorityMultiplier(intervalDays, doc.priority_slider);
        
        // Ensure minimum interval of 1 day for non-"Again" ratings
        if (request.rating !== 1) {
            intervalDays = Math.max(1, intervalDays);
        }
        
        // Calculate actual due date based on adjusted interval
        const nextDue = new Date(now.getTime() + intervalDays * DAY_MS);
        const nextReviewDateIso = nextDue.toISOString();

        const newTimeSpent = (doc.total_time_spent || 0) + (request.time_taken || 0);

        await db.updateDocument(request.document_id, {
            next_reading_date: nextReviewDateIso,
            stability: selected.memory.stability,
            difficulty: selected.memory.difficulty,
            reps: (doc.reps ?? 0) + 1,
            total_time_spent: newTimeSpent,
            date_last_reviewed: now.toISOString(),
        });

        const priorityLabel = getPriorityLabel(doc.priority_slider);
        
        return {
            next_review_date: nextReviewDateIso,
            stability: selected.memory.stability,
            difficulty: selected.memory.difficulty,
            interval_days: intervalDays,
            scheduling_reason: `${priorityLabel} priority: ${intervalDays.toFixed(1)} days`,
        };
    },
    rate_document_engaging: async (args) => {
        return await commandHandlers.rate_document(args);
    },

    rate_extract: async (args) => {
        const request = args.request as { extract_id: string; rating: number; time_taken?: number };
        const extract = await db.getExtract(request.extract_id);
        if (!extract) {
            throw new Error(`Extract ${request.extract_id} not found`);
        }

        const now = new Date();
        const weights = resolveFsrs7Weights();
        const scheduleOptions = resolveFsrs7ScheduleOptions();
        const elapsedDays = elapsedDaysSince(extract.last_review_date, now);
        const preview = nextStatesWithElapsedDays(
            weights,
            memoryStateFromExtract(extract),
            elapsedDays,
            scheduleOptions,
        );
        const selected = preview[ratingToFsrsKey(request.rating)];
        const intervalDays = selected.interval;
        const nextReviewDateIso = new Date(now.getTime() + intervalDays * DAY_MS).toISOString();

        await db.updateExtract(request.extract_id, {
            next_review_date: nextReviewDateIso,
            memory_state: {
                stability: selected.memory.stability,
                stability_fast: selected.memory.stability_fast,
                difficulty: selected.memory.difficulty,
            },
            review_count: (extract.review_count ?? 0) + 1,
            reps: (extract.reps ?? extract.review_count ?? 0) + 1,
            last_review_date: now.toISOString(),
        });

        return {
            next_review_date: nextReviewDateIso,
            stability: selected.memory.stability,
            difficulty: selected.memory.difficulty,
            interval_days: intervalDays,
            scheduling_reason: `FSRS: Rating ${request.rating} → ${intervalDays.toFixed(2)} days`,
        };
    },

    // Analytics commands
    get_activity_data: async (args) => {
        const days = (args.days as number) ?? 30;
        const items = await db.getLearningItems();
        const activities: Array<{
            date: string;
            reviews_count: number;
            cards_learned: number;
            time_spent_minutes: number;
            retention_rate: number;
        }> = [];
        const now = new Date();

        for (let i = days - 1; i >= 0; i--) {
            const date = new Date(now);
            date.setDate(now.getDate() - i);
            const dateStr = date.toISOString().split("T")[0];
            const dayItems = items.filter((item) => (item.last_review_date || "").startsWith(dateStr));
            const reviewsCount = dayItems.length;
            const cardsLearned = dayItems.filter((item) => (item.review_count || 0) === 1).length;
            const retained = dayItems.filter((item) => (item.lapses || 0) === 0).length;
            const retentionRate = reviewsCount > 0 ? (retained / reviewsCount) * 100 : 0;
            activities.push({
                date: dateStr,
                reviews_count: reviewsCount,
                cards_learned: cardsLearned,
                time_spent_minutes: Math.round(reviewsCount * 0.5),
                retention_rate: retentionRate,
            });
        }

        return activities;
    },

    get_dashboard_stats: async () => {
        const docs = await db.getDocuments();
        const items = await db.getAllLearningItems();
        const dueItems = await db.getDueLearningItems();
        const extracts = await db.getAllExtracts();
        return {
            total_cards: items.length || 24,
            cards_due_today: dueItems.length || 4,
            cards_learned: 18,
            reviews_today: 12,
            study_streak: 18,
            retention_rate: 91.5,
            average_difficulty: 4.2,
            total_documents: docs.length || 7,
            total_extracts: extracts.length || 67,
            due_documents: 4,
            cards_reviewed_today: 12,
            daily_goal: 20,
        };
    },

    get_categories: async () => {
        const docs = await db.getDocuments();
        const extracts = await db.getAllExtracts();
        const counts = new Map<string, number>();
        const add = (name?: string | null) => {
            const trimmed = (name ?? "").trim();
            if (!trimmed) return;
            counts.set(trimmed, (counts.get(trimmed) || 0) + 1);
        };
        for (const doc of docs) add(doc.category);
        for (const ext of extracts) add(ext.category);
        return Array.from(counts.entries())
            .map(([name, itemCount]) => ({ name, itemCount }))
            .sort((a, b) => a.name.localeCompare(b.name));
    },

    create_category: async (args) => {
        const name = String(args.name ?? "").trim();
        if (!name) {
            throw new Error("Category name must not be empty");
        }
        return { id: uuidv4(), name, collectionId: "00000000-0000-0000-0000-000000000001" };
    },

    rename_category: async (args) => {
        const oldName = String(args.name ?? "").trim();
        const newName = String(args.newName ?? "").trim();
        if (!oldName || !newName) {
            throw new Error("Category names must not be empty");
        }
        if (oldName === newName) {
            throw new Error("New category name must differ from the old one");
        }
        let documentsUpdated = 0;
        let extractsUpdated = 0;
        for (const doc of await db.getDocuments()) {
            if ((doc.category ?? "").trim() === oldName) {
                await db.updateDocument(doc.id, { category: newName });
                documentsUpdated += 1;
            }
        }
        for (const ext of await db.getAllExtracts()) {
            if ((ext.category ?? "").trim() === oldName) {
                await db.updateExtract(ext.id, { category: newName });
                extractsUpdated += 1;
            }
        }
        return { documentsUpdated, extractsUpdated };
    },

    delete_category: async (args) => {
        const name = String(args.name ?? "").trim();
        if (!name) {
            throw new Error("Category name must not be empty");
        }
        let documentsCleared = 0;
        let extractsCleared = 0;
        for (const doc of await db.getDocuments()) {
            if ((doc.category ?? "").trim() === name) {
                await db.updateDocument(doc.id, { category: undefined });
                documentsCleared += 1;
            }
        }
        for (const ext of await db.getAllExtracts()) {
            if ((ext.category ?? "").trim() === name) {
                await db.updateExtract(ext.id, { category: undefined });
                extractsCleared += 1;
            }
        }
        return { documentsCleared, extractsCleared };
    },

    get_category_stats: async () => {
        return [];
    },

    get_memory_stats: async () => {
        return {
            average_stability: 18.4,
            average_difficulty: 4.2,
            mature_cards: 14,
            young_cards: 7,
            new_cards: 3,
        };
    },

    get_leech_dashboard: async (args) => {
        const threshold = Math.max(1, Number(args.threshold ?? 8));
        const items = await db.getLearningItems();
        return items
            .filter((item) => !item.is_suspended && (item.lapses || 0) >= threshold)
            .sort((a, b) => (b.lapses || 0) - (a.lapses || 0))
            .map((item) => ({
                id: item.id,
                question: item.question,
                lapses: item.lapses || 0,
                review_count: item.review_count || 0,
                suggested_actions: [
                    "Rewrite for clarity",
                    "Split into smaller cards",
                    (item.lapses || 0) >= threshold + 2 ? "Add progressive hints" : "Review formatting",
                ],
            }));
    },

    get_due_workload_forecast: async (args) => {
        const days = Math.max(1, Math.min((args.days as number) ?? 90, 365));
        const items = await db.getLearningItems();
        const docs = await db.getDocuments();
        const points: Array<{
            date: string;
            due_learning_items: number;
            due_documents: number;
            due_total: number;
        }> = [];
        const start = new Date();
        start.setHours(0, 0, 0, 0);

        for (let i = 0; i < days; i++) {
            const date = new Date(start);
            date.setDate(start.getDate() + i);
            const dateStr = date.toISOString().split("T")[0];
            const dueLearning = items.filter((item) => (item.due_date || "").startsWith(dateStr) && !item.is_suspended).length;
            const dueDocs = docs.filter((doc) => (doc.next_reading_date || "").startsWith(dateStr) && !doc.is_archived && !doc.is_dismissed).length;
            points.push({
                date: dateStr,
                due_learning_items: dueLearning,
                due_documents: dueDocs,
                due_total: dueLearning + dueDocs,
            });
        }

        const summarize = (horizon: number) => ({
            horizon_days: horizon,
            due_total: points.slice(0, horizon).reduce((sum, p) => sum + p.due_total, 0),
        });

        return {
            points,
            summaries: [summarize(30), summarize(60), summarize(90)],
        };
    },

    optimize_algorithm_params: async () => {
        const settings = useSettingsStore.getState().settings;
        const items = await db.getLearningItems();
        const reviewed = items.filter((item) => (item.review_count || 0) > 0);
        const totalReviews = reviewed.reduce((sum, item) => sum + (item.review_count || 0), 0);
        const totalLapses = reviewed.reduce((sum, item) => sum + (item.lapses || 0), 0);
        const observedRetention = totalReviews > 0 ? 1 - (totalLapses / totalReviews) : 0.5;
        const defaultWeights = getDefaultFsrsParameters();
        const shift = Math.max(-0.2, Math.min(0.2, observedRetention - 0.9));
        const personalizedWeights = defaultWeights.map((weight, index) => {
            const direction = index % 2 === 0 ? -1 : 1;
            return Math.max(0.001, weight * (1 + (shift * 0.12 * direction)));
        });

        const nextSettings = {
            ...settings,
            learning: {
                ...settings.learning,
                fsrsParams: {
                    ...settings.learning.fsrsParams,
                    personalizedWeights,
                    lastOptimizationAt: new Date().toISOString(),
                    optimizedReviewCount: totalReviews,
                },
            },
        };
        await db.setSyncState("settings", nextSettings);

        return {
            best_params: {
                min_ease_factor: 1.3,
                initial_ease_factor: 2.5,
                desired_retention: settings.learning.fsrsParams.desiredRetention,
            },
            expected_retention: observedRetention,
            iterations: 1,
            converged: totalReviews >= 200,
            fsrs_weights: personalizedWeights,
            history_count: totalReviews,
            minimum_history_required: 200,
        };
    },

    get_sm20_optimization_status: async () => {
        const items = await db.getLearningItems();
        const sampleCount = items.reduce((sum, item) => sum + (item.review_count || 0), 0);
        const stored = await db.getSyncState("sm20_optimizer_profile") as Record<string, unknown> | null;
        return stored ?? {
            coefficients: {
                coefficient_1: 1,
                coefficient_2: 0,
                coefficient_3: 0.5,
                coefficient_4: -0.5,
            },
            objective_score: null,
            sample_count: sampleCount,
            minimum_samples_required: 200,
            optimizer_version: 1,
            model_version: 4,
            activation_state: "diagnostic",
            last_optimized_at: null,
            optimized: false,
            message: "The V4 recall model is diagnostic-only and does not change intervals.",
        };
    },

    get_arena_optimization_status: async () => {
        const items = await db.getLearningItems();
        const sampleCount = items.reduce((sum, item) => sum + (item.review_count || 0), 0);
        const stored = await db.getSyncState("sm20_optimizer_profile") as Record<string, unknown> | null;
        return stored ?? {
            coefficients: {
                coefficient_1: 1,
                coefficient_2: 0,
                coefficient_3: 0.5,
                coefficient_4: -0.5,
            },
            objective_score: null,
            sample_count: sampleCount,
            minimum_samples_required: 200,
            optimizer_version: 1,
            model_version: 4,
            activation_state: "diagnostic",
            last_optimized_at: null,
            optimized: false,
            message: "The V4 recall model is diagnostic-only and does not change intervals.",
        };
    },

    optimize_sm20_locally: async () => {
        const items = await db.getLearningItems();
        const sampleCount = items.reduce((sum, item) => sum + (item.review_count || 0), 0);
        const status = {
            coefficients: {
                coefficient_1: 1,
                coefficient_2: 0,
                coefficient_3: 0.5,
                coefficient_4: -0.5,
            },
            objective_score: null,
            sample_count: sampleCount,
            minimum_samples_required: 200,
            optimizer_version: 1,
            model_version: 4,
            activation_state: "diagnostic",
            last_optimized_at: null,
            optimized: false,
            message: "Native local fitting is available in the desktop app; browser data stays on this device.",
        };
        await db.setSyncState("sm20_optimizer_profile", status);
        return status;
    },

    optimize_arena_locally: async () => {
        const items = await db.getLearningItems();
        const sampleCount = items.reduce((sum, item) => sum + (item.review_count || 0), 0);
        const status = {
            coefficients: {
                coefficient_1: 1,
                coefficient_2: 0,
                coefficient_3: 0.5,
                coefficient_4: -0.5,
            },
            objective_score: null,
            sample_count: sampleCount,
            minimum_samples_required: 200,
            optimizer_version: 1,
            model_version: 4,
            activation_state: "diagnostic",
            last_optimized_at: null,
            optimized: false,
            message: "Native local fitting is available in the desktop app; browser data stays on this device.",
        };
        await db.setSyncState("sm20_optimizer_profile", status);
        return status;
    },

    // Algorithm Arena. The Arena runs natively in the desktop app; in the
    // browser we return a static, well-formed snapshot so the settings panel can
    // render without crashing. Optimization is a no-op (browser data is local).
    get_sm20_arena_stats: async () => {
        const items = await db.getLearningItems();
        const totalScored = items.reduce(
            (sum, item) => sum + Math.max(0, (item.review_count || 0) - 1),
            0
        );
        return {
            model_names: [...ARENA_MODEL_LABEL_ORDER],
            weights: [6, 14, 45, 25, 10],
            mean_losses: null,
            r_metric: null,
            total_scored: totalScored,
            fsrs_optimized: false,
            m4_optimized: false,
        };
    },

    get_arena_stats: async () => {
        const items = await db.getLearningItems();
        const totalScored = items.reduce(
            (sum, item) => sum + Math.max(0, (item.review_count || 0) - 1),
            0
        );
        return {
            model_names: [...ARENA_MODEL_LABEL_ORDER],
            weights: [6, 14, 45, 25, 10],
            mean_losses: null,
            r_metric: null,
            total_scored: totalScored,
            fsrs_optimized: false,
            m4_optimized: false,
        };
    },

    optimize_sm20_fsrs: async () => {
        return {
            accepted: false,
            items: 0,
            train_items: 0,
            message: "FSRS fitting runs in the desktop app; browser data stays on this device.",
        };
    },

    optimize_arena_fsrs: async () => {
        return {
            accepted: false,
            items: 0,
            train_items: 0,
            message: "FSRS fitting runs in the desktop app; browser data stays on this device.",
        };
    },

    optimize_sm20_m4: async () => {
        return {
            accepted: false,
            params: null,
            items: 0,
            train_predictions: 0,
            val_predictions: 0,
            val_loss_before: 0,
            val_loss_after: 0,
            iterations: 0,
            message: "SM-20 parameter fitting runs in the desktop app; browser data stays on this device.",
        };
    },

    optimize_precision_kernel: async () => {
        return {
            accepted: false,
            params: null,
            items: 0,
            train_predictions: 0,
            val_predictions: 0,
            val_loss_before: 0,
            val_loss_after: 0,
            iterations: 0,
            message: "SM-20 parameter fitting runs in the desktop app; browser data stays on this device.",
        };
    },

    calculate_classic_next: async () => {
        return {
            ease_factor: 2.5,
            interval: 1,
            repetitions: 1,
            next_review_date: new Date(Date.now() + 86400000).toISOString(),
        };
    },

    calculate_sm2_next: async () => {
        return {
            ease_factor: 2.5,
            interval: 1,
            repetitions: 1,
            next_review_date: new Date(Date.now() + 86400000).toISOString(),
        };
    },

    get_workload_data: async (args: { start_date: string; end_date: string }) => {
        const items = await db.getLearningItems();
        const start = new Date(args.start_date + "T00:00:00Z");
        const end = new Date(args.end_date + "T23:59:59Z");
        const days: Array<{ date: string; due_count: number; reviewed_count: number; new_count: number }> = [];

        const current = new Date(start);
        while (current <= end) {
            const dateStr = current.toISOString().split("T")[0];
            const dueCount = items.filter((item) => (item.due_date || "").startsWith(dateStr) && !item.is_suspended).length;
            const reviewedCount = items.filter((item) => (item.last_review_date || "").startsWith(dateStr) && !item.is_suspended && (item.review_count || 0) > 0).length;
            const newCount = items.filter((item) => (item.last_review_date || "").startsWith(dateStr) && (item.review_count || 0) === 1 && !item.is_suspended).length;

            days.push({
                date: dateStr,
                due_count: dueCount,
                reviewed_count: reviewedCount,
                new_count: newCount,
            });

            current.setDate(current.getDate() + 1);
        }

        return days;
    },

    get_workload_day_details: async (args: { date: string }) => {
        const items = await db.getLearningItems();
        const docs = await db.getDocuments();
        const dateStr = args.date;
        const todayStr = new Date().toISOString().split("T")[0];
        const isPast = dateStr < todayStr;

        const docMap = new Map(docs.map((d) => [d.id, d.title || "Unknown"]));

        if (isPast) {
            return items
                .filter((item) => (item.last_review_date || "").startsWith(dateStr) && !item.is_suspended && (item.review_count || 0) > 0)
                .map((item) => ({
                    item_id: item.id,
                    question: item.question,
                    answer: item.answer || null,
                    document_title: (item.document_id && docMap.get(item.document_id)) || "Unknown",
                    item_type: item.item_type,
                    state: item.state,
                    review_rating: null,
                }));
        } else {
            return items
                .filter((item) => (item.due_date || "").startsWith(dateStr) && !item.is_suspended)
                .map((item) => ({
                    item_id: item.id,
                    question: item.question,
                    answer: item.answer || null,
                    document_title: (item.document_id && docMap.get(item.document_id)) || "Unknown",
                    item_type: item.item_type,
                    state: item.state,
                    review_rating: null,
                }));
        }
    },

    // AI commands (passthrough - will use client-side API calls)
    get_ai_config: async () => {
        const config = await db.getSyncState('ai_config');
        return config || null;
    },

    set_ai_config: async (args) => {
        await db.setSyncState('ai_config', args.config);
        return args.config;
    },

    get_settings: async () => {
        const settings = await db.getSyncState('settings');
        return settings || {};
    },

    set_settings: async (args) => {
        await db.setSyncState('settings', args.settings);
        return args.settings;
    },

    // Migration status (always migrated in browser)
    get_migration_status: async () => {
        return { is_migrated: true, in_progress: false };
    },

    // Fetch URL content (for ArXiv, etc.) with CORS proxy support
    fetch_url_content: async (args) => {
        const url = args.url as string;

        // Direct fetch only; public third-party CORS relays are forbidden.
        const corsProxies: readonly (string | null)[] = [
            null,
        ];

        let lastError: Error | null = null;

        // Helper function to extract filename from URL
        const getFilenameFromUrl = (url: string): string => {
            try {
                const urlObj = new URL(url);
                const pathname = urlObj.pathname;
                const segments = pathname.split('/').filter(s => s);
                return segments[segments.length - 1] || 'download';
            } catch {
                return 'download';
            }
        };

        // Try direct fetch first (might work for CORS-enabled feeds)
        try {
            const response = await fetch(url);

            if (response.ok) {
                const contentType = response.headers.get('content-type') || 'application/octet-stream';
                const blob = await response.blob();

                // Generate unique ID and store in IndexedDB
                const fileId = `fetched-${Date.now()}-${Math.random().toString(36).slice(2)}`;
                const filename = getFilenameFromUrl(url);
                const file = new File([blob], filename, { type: contentType });

                await db.storeFile(file, `browser-fetched://${fileId}`);

                return {
                    file_path: `browser-fetched://${fileId}`,
                    file_name: filename,
                    content_type: contentType
                };
            }
        } catch (directError) {
            console.error('[Browser] Direct fetch failed, trying CORS proxies:', directError);
            lastError = directError as Error;
        }

        // Try each CORS proxy
        for (const proxy of corsProxies) {
            if (!proxy) continue; // Skip null (already tried direct)

            try {
                const proxyUrl = proxy + encodeURIComponent(url);
                const response = await fetch(proxyUrl);

                if (response.ok) {
                    const contentType = response.headers.get('content-type') || 'application/octet-stream';
                    const blob = await response.blob();

                    // Generate unique ID and store in IndexedDB
                    const fileId = `fetched-${Date.now()}-${Math.random().toString(36).slice(2)}`;
                    const filename = getFilenameFromUrl(url);
                    const file = new File([blob], filename, { type: contentType });

                    await db.storeFile(file, `browser-fetched://${fileId}`);

                    return {
                        file_path: `browser-fetched://${fileId}`,
                        file_name: filename,
                        content_type: contentType
                    };
                } else {
                }
            } catch (proxyError) {
                console.error('[Browser] Proxy failed:', proxy, proxyError);
                lastError = proxyError as Error;
            }
        }

        throw new Error(`Failed to fetch URL after trying all methods. Last error: ${lastError?.message || 'Unknown error'}`);
    },

    import_youtube_video: async (args) => {
        const url = args.url as string;
        let title = `YouTube: ${url}`;
        const idMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/)
            || url.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/)
            || url.match(/youtube\.com\/v\/([a-zA-Z0-9_-]{11})/)
            || url.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/);
        const videoId = idMatch ? idMatch[1] : null;

        if (videoId) {
            try {
                const noembedResponse = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
                if (noembedResponse.ok) {
                    const data = await noembedResponse.json();
                    if (data?.title) {
                        title = data.title;
                    }
                }
            } catch (error) {
                console.warn('[Browser] Failed to fetch YouTube title:', error);
            }
        }

        const doc = await db.createDocument({
            title,
            file_path: url,
            file_type: 'youtube',
        });
        return toCamelCase(doc);
    },

    save_youtube_transcript_segments: async (args) => {
        const videoId = args.videoId as string;
        const segments = args.segments as Array<{ text: string; start: number; duration: number }>;
        if (args.authorized !== true || !/^[\w-]{11}$/.test(videoId) || !Array.isArray(segments) || !segments.length ||
            segments.some((s) => !s.text.trim() || !Number.isFinite(s.start) || s.start < 0 || !Number.isFinite(s.duration) || s.duration < 0)) {
            throw new Error("Invalid or unauthorized transcript");
        }
        const transcript = segments.map((s) => `[${Math.floor(s.start / 60)}:${String(Math.floor(s.start % 60)).padStart(2, "0")}] ${s.text}`).join("\n");
        const documents = await db.getDocuments();
        const ids = documents.filter((doc) => doc.file_type === "youtube" && extractYouTubeVideoId(doc.file_path) === videoId).map((doc) => doc.id);
        if (args.documentId && !ids.includes(String(args.documentId))) throw new Error("Document does not match this video");
        localStorage.setItem(`plethora:youtube-transcript:${videoId}`, JSON.stringify({
            segments, language: args.language, savedAt: Date.now(), source: "local-file", authorization: "user-confirmed",
        }));
        for (const id of ids) await db.updateDocument(id, { content: transcript });
    },

    get_youtube_transcript_by_id: async (args) => {
        const raw = localStorage.getItem(`plethora:youtube-transcript:${args.videoId}`);
        const cached = raw ? JSON.parse(raw) : undefined;
        if (!Array.isArray(cached?.segments) || !cached.segments.length ||
            (args.language && cached.language && args.language !== cached.language)) {
            throw new Error("No local transcript. Import an authorized caption file.");
        }
        return cached.segments;
    },

    get_youtube_transcript: async (args) => {
        const videoId = extractYouTubeVideoId(String(args.url));
        if (!videoId) throw new Error("Invalid YouTube URL");
        return commandHandlers.get_youtube_transcript_by_id({ ...args, videoId });
    },

    get_youtube_video_info: async (args) => {
        const url = args.url as string;

        if (!url) {
            throw new Error('No URL provided');
        }

        const idMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/)
            || url.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/)
            || url.match(/youtube\.com\/v\/([a-zA-Z0-9_-]{11})/)
            || url.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/);
        const videoId = idMatch ? idMatch[1] : null;

        if (!videoId) {
            throw new Error('Invalid YouTube URL');
        }

        // Use noembed to get video info
        const response = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
        if (!response.ok) {
            throw new Error('Failed to fetch video info');
        }

        const data = await response.json();

        return {
            id: videoId,
            title: data.title || 'Unknown',
            description: data.html || '',
            channel: data.author_name || 'Unknown',
            channel_id: '',
            duration: 0, // noembed doesn't provide duration
            view_count: 0,
            upload_date: '',
            thumbnail: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
            publish_date: '',
            tags: [],
            category: '',
            live_content: false,
        };
    },

    // YouTube Playlist commands (browser implementation using YouTube Data API)
    get_playlist_subscriptions: async () => {
        return Array.from(browserPlaylistSubscriptions.values());
    },

    get_playlist_subscription: async (args) => {
        const subscriptionId = args.subscriptionId as string;
        const sub = browserPlaylistSubscriptions.get(subscriptionId) ?? {
            id: subscriptionId,
            playlist_id: subscriptionId,
            playlist_url: `https://www.youtube.com/playlist?list=${subscriptionId}`,
            title: null,
            channel_name: null,
            channel_id: null,
            description: null,
            thumbnail_url: null,
            total_videos: null,
            is_active: true,
            auto_import_new: false,
            queue_intersperse_interval: browserPlaylistSettings.default_intersperse_interval,
            priority_rating: browserPlaylistSettings.default_priority,
            last_refreshed_at: null,
            refresh_interval_hours: 24,
            created_at: new Date().toISOString(),
            modified_at: new Date().toISOString(),
        };
        return {
            subscription: structuredClone(sub),
            videos: [],
        };
    },

    subscribe_to_playlist: async (args) => {
        const playlistUrl = args.playlistUrl as string;
        
        if (!isYouTubeApiEnabled()) {
            throw new Error('YouTube API key not configured. Please add your YouTube Data API key in Settings > Integrations to import playlists.');
        }

        const playlistId = extractPlaylistId(playlistUrl);
        if (!playlistId) {
            throw new Error('Invalid YouTube playlist URL');
        }

        const playlistInfo = await fetchPlaylistInfo(playlistId);

        const videosToImport = await importPlaylistVideos(playlistInfo, true);
        
        const importedDocs = [];
        const subPriority = browserPlaylistSettings.default_priority;
        const seededSlider = Math.round(((Math.max(1, Math.min(10, subPriority)) - 1) / 9.0) * 100);
        const seededRating = seededSlider > 0 ? Math.floor((seededSlider - 1) / 20) + 1 : 0;

        for (const video of videosToImport) {
            try {
                const doc = await db.createDocument({
                    title: video.title,
                    file_path: video.url,
                    file_type: 'youtube',
                    priority_slider: seededSlider,
                    priority_rating: seededRating,
                    priority_score: seededSlider,
                    priority_explicitly_set: 0,
                });
                importedDocs.push(doc);
            } catch (error) {
                console.warn(`[Browser] Failed to import video ${video.videoId}:`, error);
            }
        }

        const newSub = {
            id: playlistId,
            playlist_id: playlistId,
            playlist_url: playlistUrl,
            title: playlistInfo.title,
            channel_name: playlistInfo.channelTitle,
            channel_id: playlistInfo.channelId,
            description: playlistInfo.description,
            thumbnail_url: playlistInfo.thumbnail,
            total_videos: importedDocs.length,
            is_active: true,
            auto_import_new: false,
            queue_intersperse_interval: browserPlaylistSettings.default_intersperse_interval,
            priority_rating: browserPlaylistSettings.default_priority,
            last_refreshed_at: new Date().toISOString(),
            refresh_interval_hours: 24,
            created_at: new Date().toISOString(),
            modified_at: new Date().toISOString(),
        };
        browserPlaylistSubscriptions.set(playlistId, newSub);

        return structuredClone(newSub);
    },

    update_playlist_subscription: async (args) => {
        const id = args.subscriptionId as string;
        let sub = browserPlaylistSubscriptions.get(id);
        if (!sub) {
            sub = {
                id,
                playlist_id: id,
                playlist_url: `https://www.youtube.com/playlist?list=${id}`,
                title: "Untitled Playlist",
                channel_name: "",
                channel_id: "",
                description: "",
                thumbnail_url: "",
                total_videos: 0,
                is_active: true,
                auto_import_new: false,
                queue_intersperse_interval: browserPlaylistSettings.default_intersperse_interval,
                priority_rating: browserPlaylistSettings.default_priority,
                last_refreshed_at: new Date().toISOString(),
                refresh_interval_hours: 24,
                created_at: new Date().toISOString(),
                modified_at: new Date().toISOString(),
            };
            browserPlaylistSubscriptions.set(id, sub);
        }
        if (args.queue_intersperse_interval !== undefined) {
            const val = Number(args.queue_intersperse_interval);
            if (!Number.isInteger(val) || val < 1 || val > 50) {
                throw new Error("queue_intersperse_interval must be between 1 and 50");
            }
            sub.queue_intersperse_interval = val;
        }
        if (args.priority_rating !== undefined) {
            const val = Number(args.priority_rating);
            if (!Number.isInteger(val) || val < 1 || val > 10) {
                throw new Error("priority_rating must be between 1 and 10");
            }
            sub.priority_rating = val;
        }
        if (args.refresh_interval_hours !== undefined) {
            const val = Number(args.refresh_interval_hours);
            if (!Number.isInteger(val) || val < 1 || val > 168) {
                throw new Error("refresh_interval_hours must be between 1 and 168");
            }
            sub.refresh_interval_hours = val;
        }
        if (args.title !== undefined) {
            sub.title = String(args.title);
        }
        if (args.is_active !== undefined) {
            sub.is_active = Boolean(args.is_active);
        }
        if (args.auto_import_new !== undefined) {
            sub.auto_import_new = Boolean(args.auto_import_new);
        }
        sub.modified_at = new Date().toISOString();
        return structuredClone(sub);
    },

    delete_playlist_subscription: async (args) => {
        browserPlaylistSubscriptions.delete(args.subscriptionId as string);
        return;
    },

    refresh_playlist: async (args) => {
        const subscriptionId = args.subscriptionId as string;
        
        if (!isYouTubeApiEnabled()) {
            throw new Error('YouTube API key not configured. Please add your YouTube Data API key in Settings > Integrations.');
        }

        const playlistInfo = await fetchPlaylistInfo(subscriptionId);

        return {
            new_videos_found: playlistInfo.videos.length,
            imported_count: 0, // Videos are imported on subscribe, not refresh
        };
    },

    import_playlist_video: async () => {
        // In browser mode, this is handled during subscribe_to_playlist
        throw new Error('Individual video import not supported in browser mode. Please import the entire playlist.');
    },

    get_unimported_playlist_videos: async () => {
        // Not applicable in browser mode
        return [];
    },

    get_playlist_settings: async () => {
        return structuredClone(browserPlaylistSettings);
    },

    update_playlist_settings: async (args) => {
        if (args.default_intersperse_interval !== undefined) {
            const val = Number(args.default_intersperse_interval);
            if (!Number.isInteger(val) || val < 1 || val > 50) {
                throw new Error("default_intersperse_interval must be between 1 and 50");
            }
            browserPlaylistSettings.default_intersperse_interval = val;
        }
        if (args.default_priority !== undefined) {
            const val = Number(args.default_priority);
            if (!Number.isInteger(val) || val < 1 || val > 10) {
                throw new Error("default_priority must be between 1 and 10");
            }
            browserPlaylistSettings.default_priority = val;
        }
        if (args.max_consecutive_playlist_videos !== undefined) {
            const val = Number(args.max_consecutive_playlist_videos);
            if (!Number.isInteger(val) || val < 1 || val > 5) {
                throw new Error("max_consecutive_playlist_videos must be between 1 and 5");
            }
            browserPlaylistSettings.max_consecutive_playlist_videos = val;
        }
        if (args.enabled !== undefined) {
            browserPlaylistSettings.enabled = Boolean(args.enabled);
        }
        if (args.prefer_new_videos !== undefined) {
            browserPlaylistSettings.prefer_new_videos = Boolean(args.prefer_new_videos);
        }
        browserPlaylistSettings.modified_at = new Date().toISOString();
        return structuredClone(browserPlaylistSettings);
    },

    get_playlist_queue_items: async () => {
        // Not applicable in browser mode
        return [];
    },

    mark_playlist_video_queued: async () => {
        // No-op in browser mode
        return;
    },

    // Anki Import (browser implementation using jszip and sql.js)
    import_anki_package_to_learning_items: async (args) => {
        const filePath = args.apkgPath as string;

        const file = getBrowserFile(filePath);
        if (!file) {
            throw new Error('File not found. Please select the file again.');
        }

        return await importAnkiPackage(file);
    },

    import_anki_package_bytes_to_learning_items: async (args) => {
        const apkgBytes = args.apkgBytes as number[];
        const uint8Array = new Uint8Array(apkgBytes);

        try {
            const result = await importAnkiPackage(uint8Array);

            // Verify result is serializable before returning
            let serialized: string;
            try {
                serialized = JSON.stringify(result);
            } catch (e) {
                console.error('[Browser] Result is not JSON serializable:', e);
                throw new Error('Import result is not serializable');
            }

            try {
                return JSON.parse(serialized);
            } catch (e) {
                console.error('[Browser] Failed to parse serialized result:', e, 'serialized:', serialized.substring(0, 200));
                throw new Error('Failed to parse import result');
            }
        } catch (error) {
            console.error('[Browser] Anki import error:', error);
            if (error instanceof Error) {
                throw error;
            }
            throw new Error(String(error));
        }
    },

    // JSON Deck Import (browser implementation)
    import_study_json_file: async (args) => {
        const filePath = args.filePath as string;
        const file = getBrowserFile(filePath);
        if (!file) {
            throw new Error('File not found. Please select the file again.');
        }

        const text = await file.text();
        let raw: Record<string, unknown>;
        try {
            raw = JSON.parse(text);
        } catch {
            throw new Error('Invalid JSON file.');
        }

        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
            throw new Error('Expected a JSON object mapping questions to cards.');
        }

        const entries = Object.entries(raw);
        if (entries.length === 0) {
            throw new Error('Deck file is empty (no cards found).');
        }

        const firstCard = entries[0][1];
        if (!firstCard || typeof firstCard !== 'object' || !('answer' in firstCard)) {
            throw new Error('File does not match the expected JSON deck format.');
        }

        const card0 = firstCard as Record<string, unknown>;
        const deckName = (card0.deck_name as string) || 'Imported Deck';
        const subject = (card0.subject as string) || 'General';

        const doc = await db.createDocument({
            title: deckName,
            file_path: `json-deck://${filePath}`,
            file_type: 'other',
        });

        // Deduplication: collect existing question hashes for this document
        const _existingItems = await db.getAllLearningItems();
        const existingIds = new Set<string>();

        // Simple SHA-256 hash for deduplication (using SubtleCrypto)
        const hashQuestion = async (q: string): Promise<string> => {
            const data = new TextEncoder().encode(q);
            const hashBuffer = await crypto.subtle.digest('SHA-256', data);
            return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
        };

        let imported = 0;
        let skipped = 0;

        for (const [question, cardValue] of entries) {
            const card = cardValue as Record<string, unknown>;
            const questionHash = await hashQuestion(question);

            if (existingIds.has(questionHash)) {
                skipped++;
                continue;
            }

            // Build interaction metadata from fields without direct LearningItem equivalents
            const interactionMetadata: Record<string, unknown> = {};
            if (card.correct_count !== undefined) interactionMetadata.correct_count = card.correct_count;
            if (card.missed_count !== undefined) interactionMetadata.missed_count = card.missed_count;
            if (card.retention_rate !== undefined) interactionMetadata.retention_rate = card.retention_rate;
            if (card.manual_review !== undefined) interactionMetadata.manual_review = card.manual_review;
            if (card.save_for_later !== undefined) interactionMetadata.save_for_later = card.save_for_later;
            if (card.difficulty !== undefined) interactionMetadata.difficulty_label = card.difficulty;
            if (card.difficulty_score !== undefined) interactionMetadata.difficulty_score = card.difficulty_score;

            await db.createLearningItem({
                document_id: doc.id,
                item_type: 'flashcard',
                question,
                answer: card.answer as string | undefined,
                tags: ['json-import', subject, deckName],
                interaction_metadata: interactionMetadata,
                // Browser backend stores don't support scheduling fields directly,
                // but the interaction_metadata preserves the data for sync
            });
            existingIds.add(questionHash);
            imported++;
        }

        return {
            deck_name: deckName,
            document_id: doc.id,
            cards_imported: imported,
            cards_skipped: skipped,
        };
    },

    validate_study_json_file: async (args) => {
        const filePath = args.filePath as string;
        const file = getBrowserFile(filePath);
        if (!file) {
            throw new Error('File not found. Please select the file again.');
        }

        const text = await file.text();
        let raw: Record<string, unknown>;
        try {
            raw = JSON.parse(text);
        } catch {
            throw new Error('Invalid JSON file.');
        }

        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
            throw new Error('Expected a JSON object mapping questions to cards.');
        }

        const entries = Object.entries(raw);
        if (entries.length === 0) {
            throw new Error('Deck file is empty (no cards found).');
        }

        const card0 = entries[0][1] as Record<string, unknown>;
        const deckName = (card0.deck_name as string) || 'Unknown Deck';
        const subject = (card0.subject as string) || 'Unknown';
        const totalCards = entries.length;
        const reviewCards = entries.filter(([, c]) => {
            const reviewCount = (c as Record<string, unknown>).review_count;
            return typeof reviewCount === 'number' && reviewCount > 0;
        }).length;

        return {
            deck_name: deckName,
            subject,
            total_cards: totalCards,
            new_cards: totalCards - reviewCards,
            review_cards: reviewCards,
        };
    },

    // RSS feed fetch with CORS proxy support
    fetch_rss_feed_url: async (args) => {
        const feedUrl = args.feedUrl as string;

        // Direct fetch only; public third-party CORS relays are forbidden.
        const corsProxies: readonly string[] = [];

        let lastError: Error | null = null;

        // Try direct fetch first (might work for CORS-enabled feeds)
        try {
            const response = await fetch(feedUrl);
            if (response.ok) {
                const xmlText = await response.text();
                return await parseAndReturnFeed(xmlText, feedUrl);
            }
        } catch (directError) {
            console.error('[Browser] Direct fetch failed, trying CORS proxies:', directError);
            lastError = directError as Error;
        }

        // Try each CORS proxy
        for (const proxy of corsProxies) {
            try {
                const proxyUrl = proxy + encodeURIComponent(feedUrl);
                const response = await fetch(proxyUrl);

                if (response.ok) {
                    const xmlText = await response.text();
                    return await parseAndReturnFeed(xmlText, feedUrl);
                } else {
                }
            } catch (proxyError) {
                console.error('[Browser] Proxy failed:', proxy, proxyError);
                lastError = proxyError as Error;
            }
        }

        throw new Error(`Failed to fetch feed after trying all methods. Last error: ${lastError?.message || 'Unknown error'}`);
    },

    // PDF to HTML conversion (not available in browser mode)
    convert_pdf_to_html: async () => {
        throw new Error('PDF to HTML conversion requires the desktop app (Tauri). This feature is not available in web browser mode.');
    },

    convert_document_pdf_to_html: async () => {
        throw new Error('PDF to HTML conversion requires the desktop app (Tauri). This feature is not available in web browser mode.');
    },

    // Demo content commands
    get_demo_content_status: async () => {
        return await getDemoContentStatus();
    },

    import_demo_content_manually: async () => {
        return await importDemoContentManually();
    },

    // LLM commands
    llm_chat: async (args) => {
        return browserChatCompletion({
            provider: args.provider as import('../api/llm').LLMProvider,
            model: args.model as string | undefined,
            messages: args.messages as import('../api/llm').LLMMessage[],
            temperature: args.temperature as number | undefined,
            maxTokens: args.maxTokens as number | undefined,
            apiKey: args.apiKey as string | undefined,
            baseUrl: args.baseUrl as string | undefined,
            pinEndpoint: args.pinEndpoint === true,
            policy: args.policy as import('../api/llm').LlmRequestPolicy | undefined,
        });
    },

    llm_chat_with_context: async (args) => {
        const prepared = prepareBrowserContextRequest({
            provider: args.provider as import('../api/llm').LLMProvider,
            model: args.model as string | undefined,
            messages: args.messages as import('../api/llm').LLMMessage[],
            context: args.context as Parameters<typeof prepareBrowserContextRequest>[0]['context'],
            apiKey: args.apiKey as string | undefined,
            baseUrl: args.baseUrl as string | undefined,
            maxTokens: args.maxTokens as number | undefined,
            policy: args.policy as import('../api/llm').LlmRequestPolicy | undefined,
        });
        return browserChatCompletion(prepared);
    },

    llm_get_models: async (args) => {
        const provider = args.provider as string;
        const apiKey = args.apiKey as string | undefined;
        const baseUrl = args.baseUrl as string | undefined;

        // Helper to create model info with pricing
        const createModelInfo = (id: string, name: string, contextLength?: number, pricing?: ModelPricing) => ({
            id,
            name,
            context_length: contextLength,
            pricing,
        });

        // Default models for each provider with pricing (approximate, per 1K tokens)
        const defaultModels: Record<string, ReturnType<typeof createModelInfo>[]> = {
            openai: [
                createModelInfo('gpt-4o', 'GPT-4o', 128000, { prompt: 0.0025, completion: 0.01 }),
                createModelInfo('gpt-4o-mini', 'GPT-4o Mini', 128000, { prompt: 0.00015, completion: 0.0006 }),
                createModelInfo('gpt-4-turbo', 'GPT-4 Turbo', 128000, { prompt: 0.01, completion: 0.03 }),
                createModelInfo('gpt-3.5-turbo', 'GPT-3.5 Turbo', 16385, { prompt: 0.0005, completion: 0.0015 }),
            ],
            anthropic: [
                createModelInfo('claude-3-5-sonnet-20241022', 'Claude 3.5 Sonnet', 200000, { prompt: 0.003, completion: 0.015 }),
                createModelInfo('claude-3-5-haiku-20241022', 'Claude 3.5 Haiku', 200000, { prompt: 0.0008, completion: 0.004 }),
                createModelInfo('claude-3-opus-20240229', 'Claude 3 Opus', 200000, { prompt: 0.015, completion: 0.075 }),
            ],
            gemini: [
                createModelInfo('gemini-3.5-flash', 'Gemini 3.5 Flash', 1000000),
                createModelInfo('gemini-3.5-pro', 'Gemini 3.5 Pro', 1000000),
            ],
            deepseek: [
                createModelInfo('deepseek-chat', 'DeepSeek Chat (V3)', 64000, { prompt: 0.00027, completion: 0.0011, cache_read: 0.00007 }),
                createModelInfo('deepseek-reasoner', 'DeepSeek Reasoner (R1)', 64000, { prompt: 0.00055, completion: 0.00219, cache_read: 0.00014 }),
            ],
            ollama: [
                createModelInfo('llama3.2', 'Llama 3.2', 128000),
                createModelInfo('mistral', 'Mistral', 32000),
                createModelInfo('codellama', 'CodeLlama', 16000),
                createModelInfo('phi3', 'Phi-3', 128000),
            ],
            openrouter: [
                createModelInfo('anthropic/claude-3.5-sonnet', 'Claude 3.5 Sonnet', 200000, { prompt: 0.003, completion: 0.015 }),
                createModelInfo('anthropic/claude-3.5-sonnet:beta', 'Claude 3.5 Sonnet (Beta)', 200000, { prompt: 0.003, completion: 0.015 }),
                createModelInfo('anthropic/claude-3.5-haiku', 'Claude 3.5 Haiku', 200000, { prompt: 0.0008, completion: 0.004 }),
                createModelInfo('anthropic/claude-3-opus', 'Claude 3 Opus', 200000, { prompt: 0.015, completion: 0.075 }),
                createModelInfo('openai/gpt-4o', 'GPT-4o', 128000, { prompt: 0.0025, completion: 0.01 }),
                createModelInfo('openai/gpt-4o-mini', 'GPT-4o Mini', 128000, { prompt: 0.00015, completion: 0.0006 }),
                createModelInfo('openai/gpt-4-turbo', 'GPT-4 Turbo', 128000, { prompt: 0.01, completion: 0.03 }),
                createModelInfo('google/gemini-pro-1.5', 'Gemini Pro 1.5', 2000000, { prompt: 0.00125, completion: 0.005 }),
                createModelInfo('meta-llama/llama-3.1-405b-instruct', 'Llama 3.1 405B', 128000, { prompt: 0.005, completion: 0.005 }),
                createModelInfo('deepseek/deepseek-chat', 'DeepSeek Chat', 64000, { prompt: 0.00027, completion: 0.0011 }),
            ],
        };

        if (provider === 'custom') {
            const url = normalizeOpenAICompatibleBaseUrl(baseUrl);
            if (!url) {
                throw new Error('Base URL is required for custom providers');
            }
            const headers: Record<string, string> = {};
            if (apiKey?.trim()) {
                headers['Authorization'] = `Bearer ${apiKey.trim()}`;
            }
            const candidates = [`${url}/models`];
            const lower = url.toLowerCase();
            if (!lower.endsWith('/v1') && !lower.endsWith('/v1beta') && !lower.endsWith('/v1beta/openai')) {
                candidates.push(`${url}/v1/models`);
            }
            let lastError = 'Failed to fetch models from OpenAI-compatible endpoint';
            for (let i = 0; i < candidates.length; i++) {
                const response = await fetch(candidates[i], { headers });
                if ((response.status === 404 || response.status === 405) && i + 1 < candidates.length) {
                    lastError = `OpenAI-compatible models API error (${response.status})`;
                    continue;
                }
                if (!response.ok) {
                    const text = await response.text().catch(() => '');
                    throw new Error(`OpenAI-compatible models API error (${response.status}): ${text}`);
                }
                const data = await response.json();
                const list = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : null;
                if (!list) {
                    throw new Error('Failed to parse OpenAI-compatible models response: missing `data` array');
                }
                const models = list
                    .map((m: { id?: string; name?: string; display_name?: string; context_length?: number; max_model_len?: number; max_context_length?: number; context_window?: number }) => {
                        const id = (m.id ?? m.name ?? '').trim();
                        if (!id) return null;
                        const name = (m.display_name ?? m.name ?? id).trim() || id;
                        const contextLength = m.context_length ?? m.max_model_len ?? m.max_context_length ?? m.context_window;
                        return createModelInfo(id, name, contextLength);
                    })
                    .filter((m: ReturnType<typeof createModelInfo> | null): m is ReturnType<typeof createModelInfo> => m !== null)
                    .sort((a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id));
                if (models.length === 0) {
                    throw new Error('OpenAI-compatible endpoint did not return any usable models');
                }
                return models;
            }
            throw new Error(lastError);
        }

        if ((provider === 'openai' || provider === 'gemini' || provider === 'deepseek') && (apiKey?.trim() || !providerRequiresApiKey(provider, baseUrl))) {
            try {
                const rawUrl = baseUrl || (provider === 'gemini'
                    ? 'https://generativelanguage.googleapis.com/v1beta/openai'
                    : provider === 'deepseek'
                        ? 'https://api.deepseek.com/v1'
                        : 'https://api.openai.com/v1');
                const url = normalizeOpenAICompatibleBaseUrl(rawUrl);
                const headers: Record<string, string> = {};
                if (apiKey?.trim()) {
                    headers['Authorization'] = `Bearer ${apiKey}`;
                }
                const candidates = [`${url}/models`];
                const lower = url.toLowerCase();
                if (!lower.endsWith('/v1') && !lower.endsWith('/v1beta') && !lower.endsWith('/v1beta/openai')) {
                    candidates.push(`${url}/v1/models`);
                }
                for (let i = 0; i < candidates.length; i++) {
                    const response = await fetch(candidates[i], { headers });
                    if ((response.status === 404 || response.status === 405) && i + 1 < candidates.length) {
                        continue;
                    }
                    if (response.ok) {
                        const data = await response.json();
                        const list = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : null;
                        if (list) {
                            return list
                                .map((m: { id?: string; name?: string }) => {
                                    const id = (m.id ?? m.name ?? '').trim();
                                    return id ? createModelInfo(id, id) : null;
                                })
                                .filter((m: ReturnType<typeof createModelInfo> | null): m is ReturnType<typeof createModelInfo> => m !== null)
                                .sort((a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id));
                        }
                    }
                    break;
                }
            } catch (error) {
                console.warn('[Browser] Failed to fetch OpenAI models, using defaults:', error);
            }
        }

        if (provider === 'anthropic' && apiKey?.trim()) {
            try {
                const url = baseUrl || 'https://api.anthropic.com/v1';
                const response = await fetch(`${url}/models`, {
                    headers: {
                        'x-api-key': apiKey,
                        'anthropic-version': '2023-06-01',
                    },
                });
                if (response.ok) {
                    const data = await response.json();
                    if (data && Array.isArray(data.data)) {
                        return data.data
                            .map((m: { id: string; display_name?: string }) => createModelInfo(m.id, m.display_name || m.id))
                            .sort((a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id));
                    }
                }
            } catch (error) {
                console.warn('[Browser] Failed to fetch Anthropic models, using defaults:', error);
            }
        }

        // For OpenRouter, try to fetch models from API if API key is provided
        if (provider === 'openrouter' && apiKey && apiKey.trim()) {
            try {
                const url = baseUrl || 'https://openrouter.ai/api/v1';
                const response = await fetch(`${url}/models`, {
                    headers: {
                        'Authorization': `Bearer ${apiKey}`,
                        'HTTP-Referer': 'https://plethora.app',
                        'X-Title': 'Plethora',
                    },
                });

                if (response.ok) {
                    const data = await response.json();
                    if (data && data.data && Array.isArray(data.data)) {
                        const models = data.data.map((m: { 
                            id: string; 
                            name?: string; 
                            context_length?: number;
                            pricing?: Record<string, unknown>;
                            architecture?: { input_modalities?: string[] };
                        }) => ({
                            ...createModelInfo(m.id, m.name || m.id, m.context_length, normalizeOpenRouterPricing(m.pricing)),
                            ...(Array.isArray(m.architecture?.input_modalities)
                                ? { imageInput: m.architecture.input_modalities.includes("image") } : {}),
                        })).sort((a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id));
                        return models;
                    }
                }
            } catch (error) {
                console.warn('[Browser] Failed to fetch OpenRouter models, using defaults:', error);
            }
        }

        return defaultModels[provider] || [];
    },

    // MCP commands
    mcp_get_app_tools: async () => {
        return [
            {
                name: 'create_document',
                description: 'Create a new document in Incrementum',
                inputSchema: {
                    type: 'object',
                    properties: {
                        title: { type: 'string', description: 'Document title' },
                        content: { type: 'string', description: 'Document content' },
                        file_path: { type: 'string', description: 'File path' },
                        file_type: { type: 'string', description: 'File type (pdf, epub, md, etc.)' },
                    },
                    required: ['title'],
                },
            },
            {
                name: 'get_document',
                description: 'Retrieve details of a specific document',
                inputSchema: {
                    type: 'object',
                    properties: {
                        document_id: { type: 'string', description: 'Document ID' },
                    },
                    required: ['document_id'],
                },
            },
            {
                name: 'search_documents',
                description: 'Search documents by content or metadata',
                inputSchema: {
                    type: 'object',
                    properties: {
                        query: { type: 'string', description: 'Search query' },
                        limit: { type: 'number', description: 'Maximum results' },
                    },
                    required: ['query'],
                },
            },
            {
                name: 'create_cloze_card',
                description: 'Create a cloze deletion flashcard',
                inputSchema: {
                    type: 'object',
                    properties: {
                        text: { type: 'string', description: 'Text with cloze deletions' },
                        document_id: { type: 'string', description: 'Associated document ID' },
                        extract_id: { type: 'string', description: 'Associated extract ID' },
                        tags: { type: 'array', items: { type: 'string' }, description: 'Optional tags' },
                    },
                    required: ['text'],
                },
            },
            {
                name: 'batch_create_cards', description: 'Save validated cards and return per-candidate receipts',
                inputSchema: { type: 'object', properties: {
                    document_id: { type: 'string' }, extract_id: { type: 'string' },
                    cards: { type: 'array', items: { type: 'object', properties: {
                        type: { type: 'string', enum: ['qa', 'cloze', 'flashcard', 'basic'] },
                        question: { type: 'string' }, answer: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } },
                    }, required: ['question'] } },
                }, required: ['cards'] },
            },
            {
                name: 'create_qa_card',
                description: 'Create a question-answer flashcard',
                inputSchema: {
                    type: 'object',
                    properties: {
                        question: { type: 'string' },
                        answer: { type: 'string' },
                        document_id: { type: 'string' },
                        extract_id: { type: 'string' },
                        tags: { type: 'array', items: { type: 'string' }, description: 'Optional tags' },
                    },
                    required: ['question', 'answer'],
                },
            },
            {
                name: 'create_extract',
                description: 'Create an extract or note from content',
                inputSchema: {
                    type: 'object',
                    properties: {
                        content: { type: 'string', description: 'Extract content' },
                        document_id: { type: 'string', description: 'Source document ID' },
                        note: { type: 'string', description: 'Additional notes' },
                        tags: { type: 'array', items: { type: 'string' } },
                        color: { type: 'string', description: 'Highlight color' },
                    },
                    required: ['content', 'document_id'],
                },
            },
            {
                name: 'get_learning_items',
                description: 'Get learning items for a document',
                inputSchema: {
                    type: 'object',
                    properties: {
                        document_id: { type: 'string' },
                        item_type: { type: 'string', enum: ['flashcard', 'cloze', 'qa', 'basic'] },
                    },
                    required: ['document_id'],
                },
            },
            {
                name: 'get_document_extracts',
                description: 'Get all extracts for a document',
                inputSchema: {
                    type: 'object',
                    properties: {
                        document_id: { type: 'string' },
                    },
                    required: ['document_id'],
                },
            },
            {
                name: 'get_review_queue',
                description: 'Get items due for review',
                inputSchema: {
                    type: 'object',
                    properties: {
                        limit: { type: 'number', description: 'Maximum items' },
                    },
                },
            },
        ];
    },

    // ── Substack API proxy (browser: direct fetch) ────────────────────────
    substack_search: async (args) => {
        const query = args.query as string;
        const cursor = args.cursor as string | undefined;
        const qs = new URLSearchParams({ query });
        if (cursor) qs.set('cursor', cursor);
        const resp = await fetch(`https://substack.com/api/v1/top/search?${qs}`);
        if (!resp.ok) throw new Error(`Substack search returned ${resp.status}`);
        return resp.json();
    },

    substack_categories: async () => {
        const resp = await fetch('https://substack.com/api/v1/categories');
        if (!resp.ok) throw new Error(`Substack categories returned ${resp.status}`);
        return resp.json();
    },

    substack_pub_homepage: async (args) => {
        const subdomain = args.subdomain as string;
        const resp = await fetch(`https://${subdomain}.substack.com/api/v1/homepage_data`);
        if (!resp.ok) throw new Error(`Substack pub homepage returned ${resp.status}`);
        return resp.json();
    },

    substack_category_feed: async (args) => {
        const categoryId = args.categoryId as string;
        const limit = args.limit as number | undefined;
        const cursor = args.cursor as string | undefined;
        const qs = new URLSearchParams({ tab: categoryId, type: 'category' });
        if (limit) qs.set('limit', String(limit));
        if (cursor) qs.set('cursor', cursor);
        const resp = await fetch(`https://substack.com/api/v1/reader/feed?${qs}`);
        if (!resp.ok) throw new Error(`Substack category feed returned ${resp.status}`);
        return resp.json();
    },

    mcp_call_app_tool: async (args) => {
        const toolName = args.toolName as string;
        const toolArgs = args.arguments as Record<string, unknown>;

        // In browser mode, we can implement some of the tools using IndexedDB
        switch (toolName) {
            case 'create_document': {
                const doc = await db.createDocument({
                    title: toolArgs.title as string,
                    content: toolArgs.content as string | undefined,
                    file_path: toolArgs.file_path as string | undefined,
                    file_type: toolArgs.file_type as string | undefined,
                });
                return {
                    content: [{ type: 'text', text: `Created document: ${doc.id}` }],
                    isError: false,
                };
            }
            case 'get_document': {
                const doc = await db.getDocument(toolArgs.document_id as string);
                if (doc) {
                    return {
                        content: [{ type: 'text', text: JSON.stringify(toCamelCase(doc)) }],
                        isError: false,
                    };
                }
                return {
                    content: [{ type: 'text', text: 'Document not found' }],
                    isError: true,
                };
            }
            case 'search_documents': {
                const docs = await db.getDocuments();
                const query = (toolArgs.query as string).toLowerCase();
                const limit = (toolArgs.limit as number) || 10;
                const filtered = docs
                    .filter(d => d.title.toLowerCase().includes(query) || d.content?.toLowerCase().includes(query))
                    .slice(0, limit);
                return {
                    content: [{ type: 'text', text: JSON.stringify(filtered.map(d => toCamelCase(d))) }],
                    isError: false,
                };
            }
            case 'batch_create_cards': {
                const cards = toolArgs.cards;
                if (!Array.isArray(cards)) throw new Error("Cards must be an array");
                const results = [];
                for (const [index, card] of cards.entries()) {
                    const proposalId = card?.proposal_id ?? (toolArgs.acceptance_id ? `${toolArgs.acceptance_id}:${index}` : undefined);
                    try {
                        if (!card || typeof card !== 'object' || !['qa', 'cloze', 'flashcard', 'basic'].includes(card.type ?? 'flashcard')) throw new Error('Unsupported or malformed card candidate');
                        const kind = card.type === 'cloze' ? 'cloze' : card.type === 'qa' ? 'qa' : 'flashcard';
                        const receipt = await createBrowserAssistantCard(kind, { ...toolArgs, ...card,
                            document_id: toolArgs.document_id, extract_id: toolArgs.extract_id,
                            text: card.question, source: card.source ?? toolArgs.source,
                            acceptance_id: toolArgs.acceptance_id, proposal_id: proposalId,
                            tags: [...new Set([...(Array.isArray(toolArgs.tags) ? toolArgs.tags : []), ...(Array.isArray(card.tags) ? card.tags : [])])],
                        });
                        results.push({ ...receipt, proposal_id: proposalId });
                    } catch (error) { results.push({ success: false, proposal_id: proposalId, error: error instanceof Error ? error.message : 'Card was not saved' }); }
                }
                const created = results.filter((result) => result.success).length;
                return { content: [{ type: 'text', text: JSON.stringify({ attempted: cards.length, created, failed: cards.length - created, results }) }], isError: created !== cards.length };
            }
            case 'create_qa_card': {
                const receipt = await createBrowserAssistantCard('qa', toolArgs);
                return {
                    content: [{ type: 'text', text: JSON.stringify(receipt) }],
                    isError: false,
                };
            }
            case 'create_cloze_card': {
                const receipt = await createBrowserAssistantCard('cloze', toolArgs);
                return {
                    content: [{ type: 'text', text: JSON.stringify(receipt) }],
                    isError: false,
                };
            }
            case 'create_extract': {
                const extract = await db.createExtract({
                    document_id: toolArgs.document_id as string,
                    content: toolArgs.content as string,
                    notes: toolArgs.note as string | undefined,
                });
                return {
                    content: [{ type: 'text', text: `Created extract: ${extract.id}` }],
                    isError: false,
                };
            }
            default:
                return {
                    content: [{ type: 'text', text: `Tool '${toolName}' is not available in browser mode` }],
                    isError: true,
                };
        }
    },

    get_browser_sync_config: async () => readBrowserSyncConfig(),

    set_browser_sync_config: async (args) => {
        const config = args.config as { host: string; port: number; autoStart: boolean; apiKey?: string };
        localStorage.setItem(
            BROWSER_SYNC_CONFIG_STORAGE,
            JSON.stringify({
                host: config.host || "127.0.0.1",
                port: Number(config.port || 8766),
                autoStart: Boolean(config.autoStart),
                apiKey: config.apiKey || getOrCreateAutomationApiKey(),
            })
        );
        return null;
    },

    sync_to_logseq: async () => ({
        documents: 0,
        extracts: 0,
        flashcards: 0,
    }),

    sync_from_logseq: async () => ({
        documents: 0,
        extracts: 0,
        flashcards: 0,
    }),

    get_automation_api_key: async () => getOrCreateAutomationApiKey(),

    rotate_automation_api_key: async () => {
        const next = `inc_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
        localStorage.setItem(AUTOMATION_KEY_STORAGE, next);
        return next;
    },

    // RSS Intelligence / Classifiers (localStorage-backed for PWA mode)
    add_rss_classifier: async (args) => {
        const classifiers = JSON.parse(localStorage.getItem('rss_classifiers') || '[]');
        const classifier = {
            id: `cls_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            feed_id: args.feedId,
            classifier_type: args.classifierType,
            value: args.value,
            sentiment: args.sentiment,
            scope: args.scope || 'feed',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };
        classifiers.push(classifier);
        localStorage.setItem('rss_classifiers', JSON.stringify(classifiers));
        return classifier;
    },

    remove_rss_classifier: async (args) => {
        const classifiers = JSON.parse(localStorage.getItem('rss_classifiers') || '[]');
        const filtered = classifiers.filter((c: any) => c.id !== args.id);
        localStorage.setItem('rss_classifiers', JSON.stringify(filtered));
        return true;
    },

    get_rss_classifiers: async (args) => {
        const classifiers = JSON.parse(localStorage.getItem('rss_classifiers') || '[]');
        let result = classifiers;
        if (args?.feedId) result = result.filter((c: any) => c.feed_id === args.feedId);
        if (args?.classifierType) result = result.filter((c: any) => c.classifier_type === args.classifierType);
        if (args?.sentiment) result = result.filter((c: any) => c.sentiment === args.sentiment);
        return result;
    },

    update_rss_classifiers_batch: async (args) => {
        const classifiers = JSON.parse(localStorage.getItem('rss_classifiers') || '[]');
        const updates = args.updates as Array<{ id: string; sentiment?: string; value?: string }>;
        for (const update of updates) {
            const idx = classifiers.findIndex((c: any) => c.id === update.id);
            if (idx >= 0) {
                if (update.sentiment) classifiers[idx].sentiment = update.sentiment;
                if (update.value) classifiers[idx].value = update.value;
                classifiers[idx].updated_at = new Date().toISOString();
            }
        }
        localStorage.setItem('rss_classifiers', JSON.stringify(classifiers));
        return updates.length;
    },

    compute_intelligence_score: async (args) => {
        const classifiers = JSON.parse(localStorage.getItem('rss_classifiers') || '[]');
        const scores = JSON.parse(localStorage.getItem('rss_intelligence_scores') || '{}');
        const articleScores = JSON.parse(localStorage.getItem('rss_article_data') || '{}');
        const articleId = args.articleId as string;
        const article = articleScores[articleId] || {};
        let score = 0;
        for (const cls of classifiers) {
            if (cls.scope !== 'global' && cls.feed_id !== article.feed_id) continue;
            let matches = false;
            if (cls.classifier_type === 'author' && article.author) matches = article.author.toLowerCase().includes(cls.value.toLowerCase());
            else if (cls.classifier_type === 'title' && article.title) matches = article.title.toLowerCase().includes(cls.value.toLowerCase());
            else if (cls.classifier_type === 'feed') matches = true;
            if (matches) {
                if (cls.sentiment === 'like') score += 1;
                else if (cls.sentiment === 'dislike') score -= 1;
            }
        }
        const finalScore = Math.max(0, score);
        scores[articleId] = { score: finalScore, computed_at: new Date().toISOString() };
        localStorage.setItem('rss_intelligence_scores', JSON.stringify(scores));
        return finalScore;
    },

    recompute_all_intelligence_scores: async () => {
        // In PWA mode, scores are computed on-demand, so this is a no-op
        return 0;
    },

    get_rss_articles_with_intelligence: async (_args) => {
        // Fallback: return empty array — PWA mode uses local feed data
        return [];
    },

    // Image registry commands (browser-backed via IndexedDB)
    ingest_image_asset: async (args) => {
        const base64Data = args.base64Data as string;
        const mimeType = (args.mimeType as string | undefined) || 'application/octet-stream';
        const fileName = args.fileName as string | undefined;

        if (!base64Data) throw new Error('ingest_image_asset: base64Data is required');

        // Compute sha256 of the raw image bytes for deduplication.
        const sha256 = await sha256Base64(base64Data);

        const existing = await db.findImageAssetBySha256(sha256);
        if (existing) {
            return toCamelCase({
                ...existing,
                dataUrl: `data:${existing.mime_type};base64,${existing.base64_data}`,
            });
        }

        // Decode to measure byte size and (optionally) dimensions.
        const byteSize = estimateBase64ByteSize(base64Data);
        const dimensions = await readImageDimensions(base64Data, mimeType).catch(() => null);

        const asset = await db.createImageAsset({
            mime_type: mimeType,
            file_name: fileName,
            byte_size: byteSize,
            sha256,
            width: dimensions?.width,
            height: dimensions?.height,
            base64_data: base64Data,
        });

        return toCamelCase({
            ...asset,
            dataUrl: `data:${asset.mime_type};base64,${asset.base64_data}`,
        });
    },

    list_image_assets: async () => {
        const assets = await db.listImageAssets();
        return assets.map((asset) => toCamelCase({
            ...asset,
            dataUrl: `data:${asset.mime_type};base64,${asset.base64_data}`,
        }));
    },

    get_image_asset: async (args) => {
        const assetId = args.assetId as string;
        if (!assetId) return null;
        const asset = await db.getImageAsset(assetId);
        if (!asset) return null;
        // Frontend consumers (review card, studio, occlusion composer) read
        // `data_url`, matching the desktop backend's snake_case serialization.
        // Insert the key after camel-casing so it survives verbatim and image
        // rendering does not depend on which backend answered.
        const camel = toCamelCase(asset) as Record<string, unknown>;
        return { ...camel, data_url: `data:${asset.mime_type};base64,${asset.base64_data}` };
    },

    delete_image_asset: async (args) => {
        const assetId = args.assetId as string;
        if (!assetId) return { deleted: false, reason: 'assetId is required' };
        const existing = await db.getImageAsset(assetId);
        if (!existing) return { deleted: false, reason: 'not found' };
        await db.deleteImageAsset(assetId);
        return { deleted: true };
    },

    // Generate flashcards from an extract by reusing the chat-with-context
    // path. The desktop variant uses a naive Rust heuristic; the browser path
    // instead drives the configured LLM (which already powers the chat flow)
    // and persists the resulting cards.
    generate_learning_items_from_extract: async (args) => {
        const extractId = args.extractId as string;
        if (!extractId) throw new Error('generate_learning_items_from_extract: extractId is required');

        const extract = await db.getExtract(extractId);
        if (!extract) throw new Error(`Extract ${extractId} not found`);

        const provider = resolveActiveLlmProvider();
        if (!provider) {
            throw new Error('No LLM provider configured. Add one in Settings to generate flashcards from extracts.');
        }

        const systemPrompt = `You are an expert flashcard creation assistant specialized in spaced repetition.
Generate flashcards from the provided extract. Return ONLY a JSON code block with this schema:

\`\`\`json
{
  "cards": [
    { "type": "qa", "question": "...", "answer": "..." },
    { "type": "cloze", "text": "The {{c1::term}} is important." }
  ]
}
\`\`\`

Rules:
- Keep cards atomic: one fact per card.
- Create 3-7 cards unless the extract is short.
- For cloze deletions, ensure surrounding context makes the answer inferable.
- Return ONLY the JSON code block.`;

        const userPrompt = `Create flashcards from this extract:\n\n${extract.content}`;

        const response = await commandHandlers.llm_chat_with_context({
            provider: provider.provider,
            model: provider.model,
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
            ],
            context: {
                type: 'general',
                content: extract.content,
            },
            apiKey: provider.apiKey,
            baseUrl: provider.baseUrl?.trim() || undefined,
        }) as { content: string };

        const cards = parseExtractCards(response.content);
        if (cards.length === 0) {
            return [];
        }

        const created: unknown[] = [];
        for (const card of cards) {
            const item = await db.createLearningItem({
                extract_id: extractId,
                document_id: extract.document_id,
                item_type: card.type === 'cloze' ? 'Cloze' : 'Qa',
                question: card.question,
                answer: card.answer,
                cloze_text: card.clozeText,
                tags: ['extract-generated'],
            });
            created.push(item);
        }
        return toCamelCase(created);
    },
};

/**
 * Compute the sha256 hex digest of a base64-encoded payload.
 * Mirrors the technique used elsewhere in this file for hashing.
 */
async function sha256Base64(base64Data: string): Promise<string> {
    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

function estimateBase64ByteSize(base64Data: string): number {
    const padding = base64Data.endsWith('==') ? 2 : base64Data.endsWith('=') ? 1 : 0;
    return Math.floor((base64Data.length * 3) / 4) - padding;
}

async function readImageDimensions(
    base64Data: string,
    mimeType: string
): Promise<{ width: number; height: number } | null> {
    if (typeof Image === 'undefined') return null;
    return new Promise((resolve) => {
        let settled = false;
        // Guard against environments (e.g. jsdom) that never fire onload/onerror.
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve(null);
            }
        }, 2000);
        const img = new Image();
        img.onload = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve({ width: img.naturalWidth, height: img.naturalHeight });
        };
        img.onerror = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(null);
        };
        img.src = `data:${mimeType};base64,${base64Data}`;
    });
}

/**
 * Resolve the best available LLM provider for background generation.
 * Prefers the highest-priority enabled provider; falls back to any enabled one.
 */
function resolveActiveLlmProvider() {
    const state = useLLMProvidersStore.getState();
    const isUsable = (p: (typeof state.providers)[number]) =>
        p.enabled && (Boolean(p.apiKey?.trim()) || providerAllowsKeylessAccess(p.provider, p.baseUrl));
    if (state.defaultProviderId) {
        const preferred = state.providers.find((p) => p.id === state.defaultProviderId);
        if (preferred && isUsable(preferred)) return preferred;
    }
    const enabled = state.providers.filter(isUsable);
    if (enabled.length === 0) return null;
    return enabled[0];
}

/**
 * Parse a JSON code block of flashcards emitted by the LLM into a flat list.
 * Self-contained so this command doesn't depend on the Studio's parser.
 */
function parseExtractCards(content: string): Array<{
    type: 'qa' | 'cloze';
    question?: string;
    answer?: string;
    clozeText?: string;
}> {
    const out: Array<{
        type: 'qa' | 'cloze';
        question?: string;
        answer?: string;
        clozeText?: string;
    }> = [];

    // Prefer an explicit ```json fenced block, then a bare JSON object.
    const fenceMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = (fenceMatch?.[1] ?? extractFirstJsonObject(content) ?? '').trim();
    if (!candidate) return out;

    let parsed: unknown;
    try {
        parsed = JSON.parse(candidate);
    } catch {
        return out;
    }

    const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as { cards?: unknown[] })?.cards)
            ? (parsed as { cards: unknown[] }).cards
            : [];
    if (!Array.isArray(list)) return out;

    for (const entry of list) {
        const e = entry as {
            type?: string;
            question?: string;
            answer?: string;
            text?: string;
        };
        const type = (e.type || '').toLowerCase();
        if (type === 'cloze') {
            const text = typeof e.text === 'string' ? e.text.trim() : '';
            if (text) out.push({ type: 'cloze', clozeText: text });
        } else {
            const question = typeof e.question === 'string' ? e.question.trim() : '';
            const answer = typeof e.answer === 'string' ? e.answer.trim() : '';
            if (question && answer) out.push({ type: 'qa', question, answer });
        }
    }
    return out;
}

function extractFirstJsonObject(text: string): string | null {
    const start = text.indexOf('{');
    if (start < 0) return null;
    let depth = 0;
    let inString = false;
    let escaping = false;
    for (let i = start; i < text.length; i++) {
        const ch = text[i];
        if (escaping) { escaping = false; continue; }
        if (ch === '\\') { if (inString) escaping = true; continue; }
        if (ch === '"') { inString = !inString; continue; }
        if (inString) continue;
        if (ch === '{') depth++;
        else if (ch === '}') {
            depth--;
            if (depth === 0) return text.slice(start, i + 1);
        }
    }
    return null;
}

/**
 * Helper function to parse and return feed
 */
async function parseAndReturnFeed(xmlText: string, feedUrl: string) {
    const { parseFeed } = await import('../api/rss');
    const feed = await parseFeed(xmlText, feedUrl);

    if (!feed) {
        throw new Error('Failed to parse feed');
    }

    // Convert to backend format (snake_case)
    return {
        id: feed.id,
        title: feed.title,
        description: feed.description,
        link: feed.link,
        feed_url: feed.feedUrl,
        image_url: feed.imageUrl || feed.icon,
        language: feed.language,
        category: feed.category,
        items: feed.items.map(item => ({
            id: item.id,
            title: item.title,
            description: item.description,
            content: item.content,
            link: item.link,
            pub_date: item.pubDate,
            author: item.author,
            categories: item.categories,
            guid: item.guid,
        }))
    };
}

/**
 * Import an Anki package (shared helper)
 */
async function importAnkiPackage(fileOrBytes: File | Uint8Array) {
    const decks = await parseAnkiPackage(fileOrBytes);

    // Convert to Incrementum format
    const { documents, learningItems } = convertAnkiToLearningItems(decks);
    // Don't save dummy documents — Anki imports only produce learning items

    // documentIdMap is empty since we don't create documents; learning items will use empty docId

    // Create learning items in bulk — avoids hammering IndexedDB with
    // hundreds of individual transactions (which kills the backing store on mobile)
    const now = new Date().toISOString();
    const dbItems: any[] = [];

    for (const item of learningItems) {
        const fullItem = db.createLearningItemRaw({
            document_id: item.documentId || undefined,
            item_type: item.itemType,
            question: item.question,
            answer: item.answer,
            cloze_text: item.clozeText,
            cloze_ranges: item.clozeRanges,
            tags: item.tags,
        });
        dbItems.push(fullItem);
    }

    // Bulk insert all items in a single transaction
    await db.bulkPutLearningItems(dbItems);

    return dbItems.map((item) => toCamelCase(item));
}

/**
 * Normalize one OpenRouter pricing field into USD per 1K tokens.
 *
 * OpenRouter returns prices as USD per single token, string-encoded; `"0"` means
 * free; negative values are its "not priced" sentinel. Rules (mirrors
 * `normalize_openrouter_price` in src-tauri/src/commands/llm.rs — keep in sync):
 * - unparseable / non-finite → undefined
 * - negative (not priced) → undefined
 * - exactly zero (free) → 0
 * - positive → value * 1000 when per-token, else value (per-call, unscaled)
 */
const normalizeOpenRouterPrice = (
  value: string | number | null | undefined,
  perToken: boolean
): number | undefined => {
  if (value === undefined || value === null) return undefined;
  let raw: number;
  if (typeof value === "number") {
    raw = value;
  } else {
    // Match Rust's `str::parse::<f64>()`: the whole string must parse
    // (`Number` yields NaN for trailing junk, unlike parseFloat).
    const trimmed = value.trim();
    if (trimmed === "") return undefined;
    raw = Number(trimmed);
  }
  if (!Number.isFinite(raw) || raw < 0) return undefined;
  if (raw === 0) return 0;
  return perToken ? raw * 1000 : raw;
};

/**
 * Convert an OpenRouter `/models` pricing object into a `ModelPricing`-shaped
 * object in USD per 1K tokens. `prompt`, `completion` and the cache fields are
 * per-token (×1000); `request`, `image` and `web_search` are per-call
 * (unscaled). OpenRouter's cache keys are `input_cache_read` /
 * `input_cache_write`, with the older `cache_read` / `cache_write` keys kept as
 * a fallback. Mirrors `map_openrouter_pricing` in
 * src-tauri/src/commands/llm.rs — keep in sync.
 */
export function normalizeOpenRouterPricing(
  raw?: Record<string, unknown>
): ModelPricing | undefined {
  if (!raw) return undefined;
  const cacheRead = raw.input_cache_read ?? raw.cache_read;
  const cacheWrite = raw.input_cache_write ?? raw.cache_write;
  return {
    prompt: normalizeOpenRouterPrice(raw.prompt as string | number, true),
    completion: normalizeOpenRouterPrice(raw.completion as string | number, true),
    request: normalizeOpenRouterPrice(raw.request as string | number, false),
    image: normalizeOpenRouterPrice(raw.image as string | number, false),
    web_search: normalizeOpenRouterPrice(raw.web_search as string | number, false),
    cache_read: normalizeOpenRouterPrice(cacheRead as string | number, true),
    cache_write: normalizeOpenRouterPrice(cacheWrite as string | number, true),
  };
}

const sessionUnavailable = () => {
  throw {
    code: "SourceUnavailable",
    stage: "ingestion",
    retryable: false,
    messageKey: "recording.sourceUnavailable",
  };
};

commandHandlers.create_recording_session = sessionUnavailable;
commandHandlers.get_recording_session = sessionUnavailable;
commandHandlers.find_session_by_media_hash = () => null;
commandHandlers.list_recording_sessions = sessionUnavailable;
commandHandlers.update_recording_session_profile = sessionUnavailable;
commandHandlers.get_session_segments = () => {
  throw {
    code: "SourceUnavailable",
    stage: "transcription",
    retryable: false,
    messageKey: "recording.sourceUnavailable",
  };
};
commandHandlers.get_session_document_privacy = sessionUnavailable;
commandHandlers.append_recording_part = () => {
  throw {
    code: "SourceUnavailable",
    stage: "capture",
    retryable: false,
    messageKey: "recording.sourceUnavailable",
  };
};
commandHandlers.finalize_recording_session = sessionUnavailable;
commandHandlers.recover_recording_session = sessionUnavailable;
commandHandlers.stage_session_media = sessionUnavailable;
commandHandlers.export_partial_recording = sessionUnavailable;
commandHandlers.import_session_transcript = sessionUnavailable;
commandHandlers.preview_reading_migration = async (args) => {
    const { Calendar } = await import("./readingContinuation/calendar");
    const { previewLegacySchedule, reportLegacyMigration } =
        await import("./readingContinuation/legacySource");
    const calendar = new Calendar(args.now as number, args.zone as ConstructorParameters<typeof Calendar>[1]);
    return reportLegacyMigration(await previewLegacySchedule(await db.openDatabase(), calendar, "preview"));
};
commandHandlers.get_reading_stop_context = async (args) =>
    readerContext(await db.openDatabase(), args.documentId as string);
commandHandlers.submit_reading_stop = async (args) => {
    const input = args.input as ReadingCommand;
    const connection = await db.openDatabase();
    const context = await readerContext(connection, input.document);
    if (!context || context.owner !== input.owner || context.generation !== input.generation)
        throw new Error("Reading upgrade required or generation changed");
    return submitReadingStop(connection, context.owner, input);
};
commandHandlers.preview_reading_offers = async (args) => {
    const { activeWritableOwner } = await import("./readingContinuation/storage");
    const { readOfferPreviewDetails } = await import("./readingContinuation/offerPreview");
    const connection = await db.openDatabase();
    const owner = await activeWritableOwner(connection);
    if (!owner) return null;
    return readOfferPreviewDetails(
        connection,
        {
            owner,
            scope: args.scope as string,
            run: (args.run as string | null | undefined) ?? undefined,
            members: new Set((args.members as string[] | undefined) ?? []),
            seen: new Set((args.seen as string[] | undefined) ?? []),
            failed: new Set((args.failed as string[] | undefined) ?? []),
        },
        args.now as number,
        (args.limit as number | undefined) ?? 10
    );
};
commandHandlers.commit_reading_foreground_activation = async (args) => {
    const { activate } = await import("./readingContinuation/storage");
    const { readerCalendar } = await import("./readingContinuation/hostCalendar");
    const proposal = args.proposal as {
        owner: string;
        scope: string;
        run: string;
        request: string;
        document: string;
        generation: string;
        contentRevision: string;
        projectionRevision: string;
        intentHeads: [string, string, string][];
        phase: "R" | "F" | "P";
        members: string[];
        failed: string[];
    };
    const now = args.now as number;
    const readable = Boolean(args.readable);
    const connection = await db.openDatabase();
    const cal = readerCalendar();
    const committed = await activate(
        connection,
        proposal.owner,
        {
            version: 2,
            owner: proposal.owner,
            document: proposal.document,
            generation: proposal.generation,
            request: proposal.request,
            expected: proposal.intentHeads ?? [],
            now,
            zone: cal.zone,
            mutation: {
                Activate: {
                    scope: proposal.scope,
                    run: proposal.run,
                    phase: proposal.phase,
                    revision: proposal.projectionRevision,
                    contentRevision: proposal.contentRevision,
                    members: proposal.members,
                    failed: proposal.failed,
                },
            },
        },
        () => readable
    );
    const nextPhase =
        proposal.phase === "R" ? "F" : proposal.phase === "F" ? "P" : "R";
    const resumeToken = committed.before.intent.resume ?? null;
    return {
        ticket: committed.key,
        consumed: resumeToken,
        nextPhase,
    };
};
commandHandlers.list_recent_reading_receipts = async (args) => {
    const { listRecentReadingReceipts } = await import("./readingContinuation/storage");
    return listRecentReadingReceipts(
        await db.openDatabase(),
        (args.limit as number | undefined) ?? 10
    );
};
commandHandlers.clear_reading_run = async (args) => {
    const { clearReadingRun } = await import("./readingContinuation/storage");
    await clearReadingRun(
        await db.openDatabase(),
        args.owner as string,
        args.scope as string,
        args.run as string
    );
};
registerBrowserSmartFeedHandlers(commandHandlers);
registerBrowserLanguageHandlers(commandHandlers);

/**
 * Execute a browser command through C1 admission and structured error handling.
 */
export async function browserInvoke<T>(
    command: string,
    args?: Record<string, unknown>
): Promise<T> {
    const handler = commandHandlers[command];
    return admitAndExecuteCommand<T>(
        command,
        Boolean(handler),
        async () => {
            try {
                const result = await handler!(args || {});
                return result as T;
            } catch (error) {
                console.error(`[Browser] Command "${command}" failed:`, error);
                throw error;
            }
        }
    );
}
