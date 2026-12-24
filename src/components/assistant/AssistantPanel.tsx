import { AntigravityChatDialog } from "./AntigravityChatDialog";
import { supportsAntigravityChat, useAntigravityChatEnabled } from "../../lib/ai/antigravityChat";
import { SUBSCRIPTION_NAMES } from "../../lib/ai/subscriptionProviders";
import { libraryGenerationFailureMessage, libraryGenerationFailureContext } from "../../lib/ai/libraryGenerationFailure";
import { getActiveConversationCloudConfig, PinnedCloudProvider } from "../../lib/ai/providers/cloudProvider";
import { allowsChatCardCreation } from "../../lib/ai/assistant/toolCallParser";
import { scopedBodyTokenBudget } from "../../utils/scopedContextBudget";
import {
  attachPodcastEpisodeView,
  beginPodcastEpisodeAttempt,
  finishPodcastEpisodeAttempt,
  getPodcastEpisodeAttempt,
  invalidatePodcastEpisodeAttempt,
  isCurrentPodcastEpisodeAttempt,
  isPodcastEpisodeConversationId,
  isPodcastEpisodeOriginViewAttached,
} from "../../lib/ai/assistant/podcastConversation";
import { resolveScopedSectionContext } from "../../features/documentQa/sectionContextRequest";
import { resolveAssistantSource, type FrozenAssistantSource } from "../../lib/ai/assistant/sourceEnvelope";
import { ContextActionStrip, ContextActionMenu, QuizControls, contextActionsMatch, useTargetLabel, ACTION_CONTROL_CLASS } from "./ContextActions";
import "./context-actions.css";
import { CONTEXT_ACTIONS, CARD_ACTION_TOOLS, actionBlockReason, buildActionPrompt, captureAction, parseQuizQuestion, restoreActionEnvelope, isolateCardActionParameters, type ActionEnvelope, type ActionId, type ActionTarget, type ActionParameters, type QuizQuestion } from "../../features/assistant/contextActions/model";
import { actionSourceIdentity, resolveActionTargets } from "../../features/assistant/contextActions/targets";
import { useAssistantActionMenuBounds } from "./useAssistantActionMenuBounds";
import { useAssistantMenuDismissal } from "./useAssistantMenuDismissal";
import { resolveActionEnvelope, actionTurnContext, actionProvenance, parseSubmittedActionReply, ContextActionError } from "../../features/assistant/contextActions/execution";
import { useComposerDictation } from "../../hooks/useComposerDictation";
import { ComposerDictationButton } from "./ComposerDictationControl";
import { ASSISTANT_SLASH_COMMANDS } from "./assistantSlashCommands";
import { MobileComposerMenu } from "./mobile/MobileComposerMenu";
import { MobileChatHistory } from "./mobile/MobileChatHistory";
import {
  deleteMobileChatFromHistory,
  loadSyncedMobileChatHistory,
  readMobileChatHistory,
  saveMobileChatToHistory,
  type MobileChatHistoryEntry,
} from "./mobile/chatHistory";
import { AgentSourcePicker } from "./AgentSourcePicker";
import { useAssistantModelMenuBounds } from "./useAssistantModelMenuBounds";
import { AssistantModelPicker, type AssistantProviderOption, type AssistantProviderStatus } from "./AssistantModelPicker";
import { MOBILE_ASSISTANT_CONVERSATION_KEY, type MobileAssistantPresentation, type AssistantSourceProvenance } from "./mobile/contracts";
import { assistantSourceProvenance, authorizeAssistantHistory, mergeAssistantProvenance } from "./mobile/provenance";
import { AssistantScopeSelector } from "./AssistantScopeSelector";
import { useAssistantConversationScroll } from "./useAssistantConversationScroll";
import { usePaneId, useTabId } from "../common/Tabs/TabContent";
import { runAssistantTurn } from "../../lib/ai/assistant/orchestrator";
import { isWholeDocumentRequest } from "../../lib/ai/assistant/documentIntent";
import { countTokens } from "../../utils/tokenizer";
import { isAssistantScope, type AssistantScope, type StructuredTurnDiagnostics } from "../../lib/ai/assistant/scopes";
import { normalizeAssistantToolParameters } from "../../lib/ai/assistant/toolCallParser";
import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback, type ReactNode } from "react";
import {
  ArrowsInSimple,
  ArrowsOutSimple,
  CaretDown,
  CaretLeft,
  CaretRight,
  ChatCircle,
  Check,
  CircleNotch,
  ClockCounterClockwise,
  Code,
  Copy,
  Gear,
  GraduationCap,
  Images,
  NotePencil,
  PaperPlaneTilt,
  Plus,
  Square,
  ShareNetwork,
  SidebarSimple,
  Sparkle,
  TextT,
  X,
  Quotes,
  Pencil,
  Trash,
  FileText,
  ChatCircleText,
  ArrowsClockwise,
  Waves,
  Brain,
  Lightbulb,
} from "@phosphor-icons/react";
import { compressImage, readFileAsDataUrl } from "../../utils/imageCompression";
import { supportsVision } from "../../utils/visionCapability";
import { resolveRequestPolicy } from "../../api/llm/policy";
import { callAppMCPTool, getAppMCPTools, type MCPTool } from "../../api/mcp";
import { AssistantResponseContent } from "../common/AssistantResponseContent";
import { getAssistantAnswer, parseAssistantThinking } from "../../utils/assistantThinking";
import { useDocumentStore, useSettingsStore, useLLMProvidersStore, useReviewStore, useTabsStore } from "../../stores";
import { useStudyDeckStore } from "../../stores/studyDeckStore";
import { ReviewTab, SettingsTab } from "../tabs/TabRegistry";
import { ShareMessageDialog } from "./ShareMessageDialog";
import { copyToClipboard, generateSingleMessageMarkdown, type ConversationMessage } from "../../api/integrations";
import { useI18n } from "../../lib/i18n";
import { useContextMenu, ContextMenu, ContextMenuItem, ContextMenuItemType } from "../common/ContextMenu";
import { useToast } from "../common/Toast";
import { createExtract, patchDocumentExtractCount } from "../../api/extracts";
import { requestDestinationAction } from "../../commandPalette/destinationActions";
import { SELECTION_PRECEDENCE_INSTRUCTION, type ResolveAssistantPromptOptions, type ResolvedAssistantContext } from "../../utils/assistantContext";
import { parsePdfPageRequest, pdfSourceTokenBudget, type PdfPageSource } from "../../utils/pdfAssistantEvidence";
import type { Citation } from "../../lib/ai/assistant/conversations/types";
import { PdfAssistantCitations } from "./PdfAssistantCitations";
import {
  createSelectionAskSnapshot,
  shouldReseedSelectionSnapshot,
  SELECTION_ASK_EVENT,
  type SelectionAskEventDetail,
  type SelectionAskSnapshot,
} from "../../utils/selectionAskHandoff";
import {
  buildDocFirstExpansionInstruction,
  buildNoLiveLookupNote,
  fetchBraveSearchWithTimeout,
  formatBraveContext,
  shouldExpandBeyondDocument,
  shouldTriggerWebLookup,
  buildWebSearchQuery,
} from "../../utils/assistantExpansion";
import {
  APPLE_FM_ASSISTANT_PROVIDER,
  getStoredAssistantProvider,
  isAppleFmAssistantProvider,
  persistAssistantProvider,
  type AssistantProviderId,
} from "../../utils/assistantProvider";
import { runAssistantAppleFmChat } from "../../lib/ai/assistant/assistantAppleFmChat";
import {
  loadNativeAssistantPanelSnapshot,
  needsAssistantPanelSnapshotHydration,
  readAssistantPanelSnapshot,
  releaseRedundantAssistantPanelSnapshot,
  writeAssistantPanelSnapshot,
} from "../../lib/ai/assistant/panelConversationStorage";
import { appleFmAvailability } from "../../lib/ai/apple/foundation";
import { getAppleIntelligenceSnapshot, isAppleOsPlatform } from "../../lib/ai/apple/capabilities";
import { isSubscriptionProvider, providerAllowsKeylessAccess, providerRequiresApiKey, type ConfiguredLLMProvider } from "../../utils/llmProviderUtils";
import { invokeCommand, isTauri } from "../../lib/tauri";
import { useDocumentSections } from "../../hooks/useDocumentSections";
import { SectionMentionPopup } from "../common/SectionMentionPopup";
import { useSectionPicker } from "../common/sectionPickerModel";
import { SectionMentionCard } from "../common/SectionMentionCard";
import {
  buildSelectionFocusedContext,
  buildSectionsSnapshot,
  createSelectionSection,
  describeSectionDiagnostic,
  hashSectionContent,
  normalizeSectionTitleForMatch,
  resolvePromptSectionMentions,
  resolveSectionFocusedContext,
  type SectionNode,
  type SectionSourceReference,
} from "../../utils/sectionIndex";
import {
  buildSourceReferenceFromSection,
  referenceToToolSourceArg,
} from "../../utils/cardSourceAnchor";
import { useDocumentOutlineStore } from "../../stores/documentOutlineStore";
import { extractDocumentText, getDocument } from "../../api/documents";
import { createDocumentQaRequestContent, loadDocumentQaText } from "../../features/documentQa/sectionContextRequest";
import { ChatFlashcardCollection } from "./ChatFlashcardCollection";
import {
  buildConfirmationMessage,
  buildFlashcardToolInstruction,
  countSavedBatchCardTypes,
  withCardCandidateIdentities,
  mergeBatchCandidateResult,
  safeCardCreationError,
  extractPersistedCardId,
  getFlashcardArtifactDeckName,
  nonFlashcardToolCalls,
  persistedCardDocumentId,
  summarizeBatchCardResults,
  toolCallsToFlashcardArtifacts,
  type ChatFlashcardArtifact,
  type ToolExecutionResult,
} from "../../features/assistant/chatFlashcardArtifacts";
import {
  buildTwentyRulesSystemPrompt,
  getTwentyRulesReminderMarkdown,
  isTwentyRulesCommand,
  stripTwentyRulesCommand,
} from "../../lib/ai/knowledgeFormulation";
import {
  ASSISTANT_MESSAGE_FLASHCARD_DISPLAY_KEY,
  buildAssistantMessageFlashcardRequest,
  canCreateFlashcardsFromMessage,
  getFlashcardIneligibilityReason,
  captureDocumentContext,
  type CapturedDocumentContext,
  ASSISTANT_MESSAGE_FLASHCARD_UNAVAILABLE_KEY,
} from "../../features/assistant/assistantMessageFlashcards";
import {
  LearningAgentProposals,
  type LearningAgentRunView,
} from "./LearningAgentProposals";
import {
  bindLearningAgentPlan,
  inferLearningAgentScope,
  preflightLearningAgent,
  resolveLearningAgentScope,
  runLearningAgent,
  type LearningAgentDocumentInput,
  type LearningAgentRouteSelection,
  type LearningAgentScopeKind,
  type LearningAgentSectionInput,
} from "../../lib/ai/assistant/learningAgent";
import {
  buildAgentDraftArtifact,
  hydrateAgentDraftArtifact,
} from "../../lib/ai/assistant/learningAgentAcceptance";
import {
  consumeLearningAgentMode,
  learningAgentAvailability,
  LEARNING_AGENT_AVAILABILITY_MESSAGES,
  subscribeLearningAgentMode,
} from "../../lib/ai/assistant/learningAgentHandoff";
import { hasCloudProvider } from "../../lib/ai/provider";
import { useFeatureReadiness } from "../../lib/ai/features/useFeatureReadiness";
import { learningAgentBlockedReason } from "../../lib/ai/features/readinessCopy";
import type {
  AgentDraftArtifact,
  SelectionSnapshot,
} from "../../lib/ai/assistant/conversations/types";
import { decodeAgentDraftArtifact } from "../../lib/ai/assistant/conversations/serialize";
import type { Document } from "../../types/document";
import { t as translateRecentFeature } from "../../lib/i18n";


export interface AssistantContext {
  conversationId?: string;
  contextKey?: string;
  extractId?: string;
  sourceEnvelope?: FrozenAssistantSource;
  type: "document" | "web" | "video" | "general";
  content?: string;
  /** Parent library IDs for extracts; [] for ephemeral web sources. */
  privacyDocumentIds?: string[];
  url?: string;
  documentId?: string;
  selection?: string;
  contextWindowTokens?: number;
  position?: {
    pageNumber?: number;
    scrollPercent?: number;
    currentTime?: number;
  };
  metadata?: {
    title?: string;
    duration?: number;
    videoId?: string;
  };
  transcriptStatus?: import("../../lib/ai/assistant/scopes").TranscriptAvailabilityStatus;
  retryTranscript?: () => void;
  status?: "ready" | "loading" | "unavailable";
  statusMessage?: string;
  source?: string;
  coverage?: "full" | "window" | "chunks";
  /** Authoritative viewer-supplied sections (for example timed audiobook chapters). */
  sections?: SectionNode[];
  snapshotForSubmit?: () => AssistantContext;
  resolveForPrompt?: (prompt: string, options?: ResolveAssistantPromptOptions) => Promise<ResolvedAssistantContext>;
  getPdfPageSource?: () => PdfPageSource | undefined;
}

export interface AttachedImage {
  id: string;
  dataUrl: string;
  fileName?: string;
  fileSize?: number;
  width?: number;
  height?: number;
}

function getCoverageBadgeText(params: {
  coverage?: "full" | "window" | "chunks" | "hierarchical-full" | "none";
  diagnostics?: StructuredTurnDiagnostics;
  duration?: number;
  isVideo?: boolean;
}): string | null {
  const { coverage, diagnostics, duration, isVideo } = params;
  const effectiveCoverage = coverage ?? diagnostics?.sourceCoverage;
  if (!effectiveCoverage || effectiveCoverage === "none") return null;

  const durationStr = duration && Number.isFinite(duration) && duration > 0 ? (() => {
    const total = Math.floor(duration);
    const hours = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    return hours > 0 ? `${hours}h ${String(mins).padStart(2, "0")}m` : `${mins}m`;
  })() : undefined;

  const sourceName = isVideo ? "transcript" : "document";

  if (effectiveCoverage === "full") {
    const mode = diagnostics?.processingMode === "hierarchical" ? "Analyzed in sections" : "Direct context";
    return durationStr
      ? `Full ${sourceName} · ${durationStr} · ${mode}`
      : `Full ${sourceName} · ${mode}`;
  }
  if (effectiveCoverage === "hierarchical-full") {
    return durationStr
      ? `Full ${sourceName} · ${durationStr} · Analyzed in sections`
      : `Full ${sourceName} · Analyzed in sections`;
  }
  if (effectiveCoverage === "window") {
    return isVideo ? "Transcript excerpt" : "Document excerpt";
  }
  if (effectiveCoverage === "chunks") {
    const count = diagnostics?.windowCount ?? 1;
    return `Retrieved passages · ${count} section${count === 1 ? "" : "s"}`;
  }
  return null;
}

interface Message {
  generationFailure?: import("../../lib/ai/libraryGenerationFailure").LibraryGenerationFailureContext;
  action?: ActionEnvelope;
  quiz?: QuizQuestion;
  actionError?: boolean;
  provenance?: AssistantSourceProvenance;
  scope?: AssistantScope;
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  thinking?: string;
  timestamp: number;
  images?: AttachedImage[];
  toolCalls?: ToolCall[];
  sourceContext?: SectionSourceReference;
  pdfPageCitations?: Citation[];
  diagnostics?: StructuredTurnDiagnostics;
  sourceCoverage?: "full" | "window" | "chunks" | "hierarchical-full" | "none";
  /**
   * Learning Agent review artifact. Rendered by the dedicated proposals
   * component; never parsed as legacy tool calls or dispatched to MCP writes.
   */
  agentRun?: LearningAgentRunView;
  podcastTurn?: {
    attemptId: string;
    status: "pending" | "interrupted" | "failed" | "stopped" | "complete";
    error?: string;
  };
  podcastResponseAttemptId?: string;
}

interface ToolCall {
  name: string;
  parameters: Record<string, unknown>;
  result?: unknown;
  status: "pending" | "success" | "error";
}

export type AssistantPosition = "left" | "right";

interface AssistantPanelProps {
  context?: AssistantContext;
  onClearSelection?: () => void;
  onToolCall?: (tool: string, params: Record<string, unknown>) => Promise<unknown>;
  className?: string;
  onInputHoverChange?: (isHovered: boolean) => void;
  onWidthChange?: (width: number) => void;
  position?: AssistantPosition;
  onPositionChange?: (position: AssistantPosition) => void;
  selectedProvider?: AssistantProviderId;
  onProviderChange?: (provider: AssistantProviderId) => void;
  appendContextMessages?: boolean;
  /** Fill the host width and disable the desktop drag handle (used by mobile sheets). */
  fillContainer?: boolean;
  conversationKey?: string;
  conversationId?: string;
  mobilePresentation?: MobileAssistantPresentation;
}

const ASSISTANT_POSITION_KEY = "assistant-panel-position";
const ASSISTANT_WIDTH_KEY = "assistant-panel-width";
const PODCAST_CONVERSATION_CHANGED_EVENT = "plethora:podcast-conversation-changed";

/**
 * Split-pane layout constants, shared with the reader hosts so the assistant
 * and the reader each retain a minimum usable width during resize (#17).
 */
export const ASSISTANT_MIN_WIDTH = 300;
export const ASSISTANT_MAX_WIDTH = 800;
export const READER_MIN_WIDTH = 320;
const MAX_STORED_MESSAGES = 200;
const ASSISTANT_DRAFT_SAVE_MS = 500;
const MAX_ATTACHED_IMAGES = 4;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB raw file limit
const CARD_CREATION_TOOL_NAMES = new Set(["create_qa_card", "create_cloze_card", "batch_create_cards"]);
const ATTACHABLE_TOOL_NAMES = new Set([...CARD_CREATION_TOOL_NAMES, "create_extract"]);
const CHAT_STATUS_KEYS = {
  preparing: "assistant.chatStatus.preparing",
  sources: "assistant.chatStatus.sources",
  model: "assistant.chatStatus.model",
  tools: "assistant.chatStatus.tools",
  validation: "assistant.chatStatus.validation",
} as const;

const getDocumentDeckName = (title?: string): string | undefined => {
  const trimmed = title?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/\s*\([^)]*\)\s*$/, "").trim() || trimmed;
};

interface StoredConversation {
  scope?: AssistantScope;
  messages: Message[];
  input: string;
  updatedAt: number;
  /** Optional versioned agent draft (no controllers/transcripts). */
  agentDraft?: AgentDraftArtifact;
  /** Optional mobile history id when resuming an archived mobile chat. */
  chatId?: string;
}

type StoredConversationMap = Record<string, StoredConversation>;

const isValidMessage = (value: unknown): value is Message => {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Message>;
  return (
    typeof candidate.id === "string" &&
    (candidate.role === "user" || candidate.role === "assistant" || candidate.role === "system") &&
    typeof candidate.content === "string" &&
    typeof candidate.timestamp === "number" &&
    (candidate.images === undefined || Array.isArray(candidate.images))
  );
};

const getConversationKey = (ctx?: AssistantContext): string => {
  if (!ctx) return "general";
  if (ctx.type === "document") return `document:${ctx.contextKey || ctx.documentId || "unknown"}`;
  if (ctx.type === "video") {
    return `video:${ctx.documentId || ctx.metadata?.videoId || ctx.metadata?.title || "unknown"}`;
  }
  if (ctx.type === "web") return `web:${ctx.url || ctx.metadata?.title || "unknown"}`;
  return "general";
};

/**
 * Video documents transiently switch between `document:<id>` (before video
 * metadata/transcript loads) and `video:<id>` (once videoContext arrives).
 * Checking the sibling key prevents losing chat history across restarts.
 */
const getSiblingDocumentVideoKey = (ctx: AssistantContext | undefined, primaryKey: string): string | undefined => {
  const docId = ctx?.documentId;
  if (!docId) return undefined;
  if (primaryKey === `video:${docId}`) return `document:${docId}`;
  if (primaryKey === `document:${docId}`) return `video:${docId}`;
  return undefined;
};

const parseStoredConversations = (raw: string | null | undefined): StoredConversationMap => {
  try {
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

    const normalized: StoredConversationMap = {};
    Object.entries(parsed as Record<string, unknown>).forEach(([key, value]) => {
      if (!value || typeof value !== "object") return;
      const candidate = value as Partial<StoredConversation>;
      const messages = Array.isArray(candidate.messages)
        ? candidate.messages.filter(isValidMessage).slice(-MAX_STORED_MESSAGES).map(message => {
          const action = restoreActionEnvelope(message.action);
          const quiz = action?.actionId === "quiz" && message.quiz ? parseQuizQuestion(JSON.stringify(message.quiz)) : undefined;
          return { ...message, action, quiz: quiz ? { ...quiz, answerRevealed: message.quiz?.answerRevealed === true, hintRevealed: message.quiz?.hintRevealed === true, retired: message.quiz?.retired === true } : undefined };
        })
        : [];
      normalized[key] = {
        messages,
        scope: isAssistantScope(candidate.scope) ? candidate.scope : "chat",
        input: typeof candidate.input === "string" ? candidate.input : "",
        updatedAt: typeof candidate.updatedAt === "number" ? candidate.updatedAt : Date.now(),
        agentDraft: decodeAgentDraftArtifact(candidate.agentDraft) ?? undefined,
        ...(typeof candidate.chatId === "string" && candidate.chatId.trim()
          ? { chatId: candidate.chatId.trim() }
          : {}),
      };
    });
    return normalized;
  } catch (error) {
    console.warn("Failed to parse stored assistant conversations:", error);
    return {};
  }
};

const readStoredConversations = (): StoredConversationMap => {
  try {
    return parseStoredConversations(readAssistantPanelSnapshot());
  } catch (error) {
    console.warn("Failed to read stored assistant conversations:", error);
    return {};
  }
};

let sqliteWriteInFlight = false;
let sqlitePendingPayload: string | null = null;
let sqliteHydrationPromise: Promise<StoredConversationMap | null> | null = null;
const localConversationRevisions = new Map<string, number>();
let sqliteHydrationRevisionsAtStart = new Map<string, number>();

const conversationRevision = (key: string) => localConversationRevisions.get(key) ?? 0;

const snapshotConversationRevisions = () => new Map(localConversationRevisions);

const flushAssistantConversationsToSqlite = (payload: string) => {
  if (!isTauri()) return;
  sqlitePendingPayload = payload;
  if (sqliteWriteInFlight) return;
  sqliteWriteInFlight = true;
  void (async () => {
    try {
      while (sqlitePendingPayload !== null) {
        const nextPayload = sqlitePendingPayload;
        sqlitePendingPayload = null;
        await invokeCommand("assistant_panel_conversations_set", { payload: nextPayload });
        releaseRedundantAssistantPanelSnapshot(nextPayload);
      }
    } catch (error) {
      console.warn("Failed to persist assistant conversations to SQLite:", error);
    } finally {
      sqliteWriteInFlight = false;
    }
  })();
};

const loadAssistantConversationsFromSqliteOnce = (): Promise<StoredConversationMap | null> => {
  if (!isTauri()) return Promise.resolve(null);
  if (!sqliteHydrationPromise) {
    sqliteHydrationRevisionsAtStart = snapshotConversationRevisions();
    sqliteHydrationPromise = (async () => {
      try {
        const raw = await loadNativeAssistantPanelSnapshot();
        if (!raw) return null;
        return parseStoredConversations(raw);
      } catch (error) {
        console.warn("Failed to load assistant conversations from SQLite:", error);
        return null;
      }
    })();
  }
  return sqliteHydrationPromise;
};

const writeStoredConversations = (conversations: StoredConversationMap, options?: { skipSqlite?: boolean }) => {
  try {
    const previous = readStoredConversations();
    // Persist review drafts, not whole source passages: the agent artifact
    // already keeps source references/statuses, and a restored run re-reads
    // its cited records before anything can be saved.
    const sanitized: StoredConversationMap = {};
    for (const [key, conversation] of Object.entries(conversations)) {
      sanitized[key] = {
        ...conversation,
        messages: conversation.messages.map((message) =>
          message.agentRun
            ? {
                ...message,
                agentRun: {
                  ...message.agentRun,
                  restored: true,
                  proposals: message.agentRun.proposals.map((proposal) => ({
                    ...proposal,
                    sourceRefs: proposal.sourceRefs.map(({ text: _text, ...source }) => ({
                      ...source,
                      text: "",
                    })),
                  })),
                },
              }
            : message
        ),
      };
    }
    const serialized = JSON.stringify(sanitized);
    writeAssistantPanelSnapshot(serialized);
    const keys = new Set([...Object.keys(previous), ...Object.keys(sanitized)]);
    for (const key of keys) {
      if (JSON.stringify(previous[key]) !== JSON.stringify(sanitized[key])) {
        localConversationRevisions.set(key, conversationRevision(key) + 1);
      }
    }
    if (!options?.skipSqlite) {
      flushAssistantConversationsToSqlite(serialized);
    }
  } catch (error) {
    console.warn("Failed to persist assistant conversation:", error);
  }
};

const updateStoredPodcastConversation = (
  conversationId: string,
  update: (conversation: StoredConversation) => StoredConversation,
): StoredConversation => {
  const conversations = readStoredConversations();
  const current = conversations[conversationId] ?? {
    messages: [],
    scope: "chat" as AssistantScope,
    input: "",
    updatedAt: Date.now(),
  };
  const next = { ...update(current), updatedAt: Date.now() };
  conversations[conversationId] = next;
  writeStoredConversations(conversations);
  return next;
};

const notifyPodcastConversationChanged = (conversationId: string) => {
  window.dispatchEvent(new CustomEvent(PODCAST_CONVERSATION_CHANGED_EVENT, { detail: { conversationId } }));
};

const updateStoredPodcastTurnStatus = (
  conversationId: string,
  userMessageId: string,
  attemptId: string,
  status: NonNullable<Message["podcastTurn"]>["status"],
  error?: string,
) => updateStoredPodcastConversation(conversationId, (conversation) => ({
  ...conversation,
  messages: conversation.messages.map((message) =>
    message.id === userMessageId && message.podcastTurn?.attemptId === attemptId
      ? { ...message, podcastTurn: { attemptId, status, ...(error ? { error } : {}) } }
      : message,
  ),
}));

const completeStoredPodcastTurn = (
  conversationId: string,
  userMessageId: string,
  attemptId: string,
  assistantMessage: Message,
): Message[] => updateStoredPodcastConversation(conversationId, (conversation) => {
  const messages = conversation.messages.map((message) =>
    message.id === userMessageId && message.podcastTurn?.attemptId === attemptId
      ? { ...message, podcastTurn: { attemptId, status: "complete" as const } }
      : message,
  );
  if (!messages.some((message) => message.podcastResponseAttemptId === attemptId)) {
    messages.push({ ...assistantMessage, podcastResponseAttemptId: attemptId });
  }
  return { ...conversation, messages };
}).messages;

const getUserInputHistory = (messages: Message[]): string[] => {
  const seen = new Set<string>();
  const history: string[] = [];

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role !== "user") continue;
    const content = message.content.trim();
    if (!content || seen.has(content)) continue;
    seen.add(content);
    history.push(content);
  }

  return history;
};

const isCaretOnFirstLine = (textarea: HTMLTextAreaElement) => {
  const caret = textarea.selectionStart;
  const selectionEnd = textarea.selectionEnd;
  if (caret !== selectionEnd) return false;
  return !textarea.value.slice(0, caret).includes("\n");
};

const isCaretOnLastLine = (textarea: HTMLTextAreaElement) => {
  const caret = textarea.selectionStart;
  const selectionEnd = textarea.selectionEnd;
  if (caret !== selectionEnd) return false;
  return !textarea.value.slice(caret).includes("\n");
};

export function AssistantPanel({
  context,
  onClearSelection,
  onToolCall: _onToolCall,
  className = "",
  onInputHoverChange,
  onWidthChange,
  position: externalPosition,
  onPositionChange,
  selectedProvider: externalSelectedProvider,
  onProviderChange,
  appendContextMessages = true,
  fillContainer = false,
  conversationKey: explicitConversationKey,
  conversationId: explicitConversationId,
  mobilePresentation,
}: AssistantPanelProps) {
  const { t, locale } = useI18n();
  const ownerProfileId = "local";
  const labelActionTarget = useTargetLabel();
  const paneId = usePaneId();
  const tabId = useTabId();
  const sessionKey = explicitConversationKey ?? getConversationKey(context);
  const isPodcastSession = isPodcastEpisodeConversationId(sessionKey);
  const isMobileSession = sessionKey === MOBILE_ASSISTANT_CONVERSATION_KEY;
  const isMobilePresentation = Boolean(mobilePresentation);
  const requestEpochRef = useRef(0);
  const chatAbortRef = useRef<AbortController | null>(null);
  const podcastAttemptRef = useRef<string | null>(null);
  const podcastViewIdRef = useRef(`podcast-view-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [hydratedSessionKey, setHydratedSessionKey] = useState<string | null>(null);
  const [panelStorageReady, setPanelStorageReady] = useState(() => !needsAssistantPanelSnapshotHydration());
  useEffect(() => {
    if (!isPodcastSession) return;
    return attachPodcastEpisodeView(sessionKey, podcastViewIdRef.current);
  }, [isPodcastSession, sessionKey]);

  useEffect(() => {
    if (!isMobileSession) return;
    const background = () => {
      if (!document.hidden) return;
      requestEpochRef.current += 1;
      actionFlightRef.current = null;
      setIsLoading(false);
    };
    document.addEventListener("visibilitychange", background);
    return () => { requestEpochRef.current += 1; document.removeEventListener("visibilitychange", background); };
  }, [isMobileSession]);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [width, setWidth] = useState(() => {
    const saved = localStorage.getItem(ASSISTANT_WIDTH_KEY);
    return saved ? parseInt(saved) : 400;
  });
  const [position, setPosition] = useState<AssistantPosition>(() => {
    if (externalPosition) return externalPosition;
    const saved = localStorage.getItem(ASSISTANT_POSITION_KEY);
    return saved === "left" ? "left" : "right";
  });

  const [isResizing, setIsResizing] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [pendingReply, setPendingReply] = useState<{ attemptId: string; conversationKey: string; text: string; stage: "preparing" | "sources" | "model" | "tools" | "validation" }>();
  const [flashcardGeneratingMessageId, setFlashcardGeneratingMessageId] = useState<string | null>(null);
  useEffect(() => () => {
    // Podcast episode turns are persisted and finish in the background after
    // the panel detaches. Ordinary chat work belongs to this mounted panel.
    if (!isPodcastSession) chatAbortRef.current?.abort();
  }, [isPodcastSession]);
  const toolExecutionContextRef = useRef<CapturedDocumentContext>({});
  const cardRetriesRef = useRef(new Set<string>());
  const assistantContextMenu = useContextMenu("assistant-panel-context-menu");
  const toast = useToast();
  const [availableTools, setAvailableTools] = useState<MCPTool[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<AssistantProviderId>(() =>
    getStoredAssistantProvider("openai"),
  );
  const assistantUseAppleFoundation = useSettingsStore(
    (s) => s.settings.ai.assistantUseAppleFoundation === true,
  );
  const [appleFmAvailable, setAppleFmAvailable] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  useEffect(() => {
    if (!isPodcastSession) return;
    const handlePodcastConversationChange = (event: Event) => {
      const detail = (event as CustomEvent<{ conversationId?: string }>).detail;
      if (detail?.conversationId !== sessionKey) return;
      const stored = readStoredConversations()[sessionKey];
      const active = getPodcastEpisodeAttempt(sessionKey);
      setMessages(stored?.messages ?? []);
      if (!isInputFocused && stored) {
        setInput(stored.input);
        if (stored.scope) setScope(stored.scope);
      }
      setIsLoading(Boolean(active && active.ownerProfileId === ownerProfileId));
    };
    window.addEventListener(PODCAST_CONVERSATION_CHANGED_EVENT, handlePodcastConversationChange);
    return () => window.removeEventListener(PODCAST_CONVERSATION_CHANGED_EVENT, handlePodcastConversationChange);
  }, [isPodcastSession, isInputFocused, ownerProfileId, sessionKey]);
  const [attachedImages, setAttachedImages] = useState<AttachedImage[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const inputContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerAddRef = useRef<HTMLButtonElement>(null);
  const modelPickerTriggerRef = useRef<HTMLButtonElement>(null);
  const [isComposerMenuOpen, setIsComposerMenuOpen] = useState(false);
  const actionMoreRef = useRef<HTMLButtonElement>(null);
  const desktopActionsRef = useRef<HTMLDivElement>(null);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [menuStartsAtActions, setMenuStartsAtActions] = useState(false);
  const [manualActionTarget, setManualActionTarget] = useState<{ owner: string; key: string }>();
  const actionFlightRef = useRef<string | null>(null);
  const [dictationNotice, setDictationNotice] = useState<string | null>(null);

  // Section # mention support - new tree UX
  const [showSectionPopup, setShowSectionPopup] = useState(false);
  const [sectionQuery, setSectionQuery] = useState("");
  const [selectedSectionNodes, setSelectedSectionNodes] = useState<SectionNode[]>([]);
  const [assistantFullContent, setAssistantFullContent] = useState("");
  // The `#` section index costs a full-document text fetch plus a synchronous
  // tree build — on an EPUB that is the whole book, and doing it on document
  // open froze Scroll Mode. Nothing needs it until the user touches the input,
  // so arm it on first focus instead.
  const [sectionsArmed, setSectionsArmed] = useState(false);

  const SECTION_REGEX = /#{([^}]+)}/g;

  // Use external provider if provided
  const defaultSubscription = useLLMProvidersStore(s => s.defaultSubscription);
  const defaultProviderId = useLLMProvidersStore(s => s.defaultProviderId);
  const defaultRow = useLLMProvidersStore(s => s.providers.find(p => p.id === s.defaultProviderId));
  const activeConversationFallback = useLLMProvidersStore(getActiveConversationCloudConfig);
  const inferredPlan = useLLMProvidersStore(s => {
    const config = getActiveConversationCloudConfig(s);
    return config && isSubscriptionProvider(config.provider) ? config : undefined;
  });
  const defaultSelection = defaultProviderId ?? defaultSubscription ?? inferredPlan?.id;
  const [providerOverride, setProviderOverride] = useState<{ provider: AssistantProviderId; defaultAtSelection: typeof defaultSelection }>();
  const overrideActive = providerOverride?.defaultAtSelection === defaultSelection && !!providerOverride;
  const configuredProvidersList = useLLMProvidersStore((state) => state.providers);
  const candidateProvider = (overrideActive ? providerOverride.provider : defaultRow?.provider ?? defaultSubscription ?? inferredPlan?.provider) ?? externalSelectedProvider ?? selectedProvider;
  const candidateHasUsableConfig =
    isAppleFmAssistantProvider(candidateProvider)
      ? assistantUseAppleFoundation && appleFmAvailable
      : configuredProvidersList.some(
          (p) =>
            p.provider === candidateProvider &&
            p.enabled &&
            (isSubscriptionProvider(p.provider) ||
              Boolean(p.apiKey?.trim()) ||
              providerAllowsKeylessAccess(p.provider, p.baseUrl)),
        );
  const shouldAutoSelectConfigured =
    !overrideActive &&
    !defaultRow &&
    !defaultSubscription &&
    !inferredPlan &&
    !externalSelectedProvider &&
    !candidateHasUsableConfig &&
    Boolean(activeConversationFallback);
  const effectiveProvider: AssistantProviderId = shouldAutoSelectConfigured
    ? activeConversationFallback!.provider
    : candidateProvider;
  const effectiveProviderId = overrideActive
    ? undefined
    : defaultProviderId ?? inferredPlan?.id ?? (shouldAutoSelectConfigured ? activeConversationFallback?.id : undefined);
  const [isInputHovered, setIsInputHovered] = useState(false);
  const contextWindowTokens = useSettingsStore((state) => state.settings.ai.maxTokens);

  useEffect(() => {
    if (!isAppleOsPlatform()) return;
    let cancelled = false;
    void (async () => {
      try {
        const [snap, avail] = await Promise.all([
          getAppleIntelligenceSnapshot(),
          appleFmAvailability(),
        ]);
        if (cancelled) return;
        const ready =
          snap.foundationModels.status === "available" || avail.status === "available";
        setAppleFmAvailable(ready);
      } catch {
        if (!cancelled) setAppleFmAvailable(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  const studyDecks = useStudyDeckStore((state) => state.decks);
  const storedDocumentTitle = useDocumentStore((state) => {
    const documentId = context?.documentId;
    if (!documentId) return undefined;
    return state.documents.find((document) => document.id === documentId)?.title
      ?? (state.currentDocument?.id === documentId ? state.currentDocument.title : undefined);
  });
  const assistantDocumentTitle = context?.metadata?.title ?? storedDocumentTitle;

  // Repair successful card batches from builds that attached document_id but
  // omitted the title tag/deck. Conversations persist their tool-call status,
  // so reopening the audiobook can restore the document-bound deck; that deck
  // immediately includes the already-saved cards by document ownership.
  useEffect(() => {
    const documentId = context?.documentId;
    const deckName = getDocumentDeckName(assistantDocumentTitle);
    const explicitDeckNames = new Set<string>();
    let hasSavedDocumentCards = false;
    for (const message of messages) {
      for (const call of message.toolCalls ?? []) {
        if (!CARD_CREATION_TOOL_NAMES.has(call.name) || call.status !== "success") continue;
        hasSavedDocumentCards = true;
        // Explicit `deck:` tags on saved cards materialize their decks in the
        // same save path — a deck referenced at creation must be visible in
        // Deck Manager immediately (issue #44 bug 10).
        const tags = call.parameters?.tags;
        if (!Array.isArray(tags)) continue;
        for (const tag of tags) {
          if (typeof tag === "string" && tag.toLowerCase().startsWith("deck:")) {
            const name = tag.slice(5).trim();
            if (name) explicitDeckNames.add(name);
          }
        }
      }
    }
    if (documentId && deckName && hasSavedDocumentCards) {
      useStudyDeckStore.getState().addDeck(deckName, [deckName], documentId, "all");
    }
    if (explicitDeckNames.size > 0) {
      useStudyDeckStore.getState().ensureDecksExist([...explicitDeckNames]);
    }
  }, [assistantDocumentTitle, context?.documentId, messages]);

  // Model selection UI states and store subscription
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
  const [antigravityOpen, setAntigravityOpen] = useState(false);
  const antigravityChatEnabled = useAntigravityChatEnabled();
  const antigravityChatStrict = useSettingsStore(s => s.settings.ai.strictLocalOnly);
  const offerAntigravityChat = antigravityChatEnabled && !antigravityChatStrict && supportsAntigravityChat();

  const [isSourceMenuOpen, setIsSourceMenuOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const desktopModelMenuRef = useRef<HTMLDivElement>(null);
  useAssistantModelMenuBounds(desktopModelMenuRef, panelRef, !isMobilePresentation && isModelDropdownOpen, position);
  const closeModelPicker = useCallback(() => setIsModelDropdownOpen(false), []);
  // Whole-library RAG scope: when true, messages route through the Ask
  // library task (retrieve top-k chunks across the semantic index + grounded
  // validated answer + citations) instead of the single-document
  // chatWithContext path.
  const [scope, setScope] = useState<AssistantScope>("chat");
  const [suggestSwitchToChat, setSuggestSwitchToChat] = useState(false);

  // ── Learning Agent (explicit secondary mode) ──────────────────────────
  // Ordinary chat keeps its existing path; only this mode invokes the agent
  // adapter, and its output never enters parseToolCalls/legacy dispatch.
  const [composerMode, setComposerMode] = useState<"chat" | "agent">("chat");
  const [agentScope, setAgentScope] = useState<LearningAgentScopeKind | undefined>();
  const [agentSourceDocs, setAgentSourceDocs] = useState<LearningAgentDocumentInput[]>([]);
  const [isAgentSourcePickerOpen, setIsAgentSourcePickerOpen] = useState(false);
  const [agentProgress, setAgentProgress] = useState<{
    runId: string;
    turn: number;
    proposals: number;
    lastTool?: string;
  } | null>(null);
  const [agentNotice, setAgentNotice] = useState<string | null>(null);
  const [agentCloudRetry, setAgentCloudRetry] = useState<
    | {
        intent: string;
        documents: LearningAgentDocumentInput[];
        selection?: SelectionSnapshot;
        section?: LearningAgentSectionInput;
      }
    | null
  >(null);
  const [agentDraft, setAgentDraft] = useState<AgentDraftArtifact | undefined>();
  const [agentRevokedSourceIds, setAgentRevokedSourceIds] = useState<string[]>([]);
  const agentAbortRef = useRef<AbortController | null>(null);
  const agentRunTokenRef = useRef<string | null>(null);
  const agentFrozenSignatureRef = useRef<string | null>(null);
  const learningAgentReadiness = useFeatureReadiness("learning-agent");
  const aiAgentFeatureEnabled = useSettingsStore(
    (state) => state.settings.features?.aiAgent !== false
  );
  const agentAvailability = useMemo(
    () => learningAgentAvailability(),
    [configuredProvidersList, aiAgentFeatureEnabled]
  );
  const agentReadinessRow = learningAgentReadiness.rows[0];
  // Synchronous entry conditions hide the mode outright; probe-derived
  // readiness explains a mode that is visible but cannot start yet. The reason
  // is already translated by the helper (never a raw readiness key) and comes
  // from an unmet dependency, not from a `limitations` disclosure.
  const subscriptionAgentUnavailable = "Subscription connections support chat and diagrams. Select an API-key or local model to use Learning Agent.";
  const agentUnavailableReason = isSubscriptionProvider(effectiveProvider) ? subscriptionAgentUnavailable : !agentAvailability.available
    ? LEARNING_AGENT_AVAILABILITY_MESSAGES[
        agentAvailability.reason === "ready" ? "setup-required" : agentAvailability.reason
      ]
    : learningAgentBlockedReason(agentReadinessRow, t);

  // Document sections for # mentions
  const {
    tree: documentSectionTree,
    flat: documentSectionFlat,
  } = useDocumentSections({
    documentId: context?.extractId || (mobilePresentation && !mobilePresentation.visible) ? undefined : context?.documentId,
    content: sectionsArmed ? assistantFullContent || context?.content || "" : "",
    useStoreOutline: true,
  });
  const assistantSectionTree = context?.sections?.length ? context.sections : documentSectionTree;
  const assistantSectionFlat = context?.sections?.length ? context.sections : documentSectionFlat;

  // Pinned selection snapshot for select → Ask multi-turn threads
  // (selection-aware-assistant): the live highlight is usually gone by turn
  // two, so the first non-empty selection pins a snapshot that follow-ups
  // reuse until cleared or a new selection reseeds it.
  const [pinnedSelection, setPinnedSelection] = useState<SelectionAskSnapshot | null>(null);
  const [pinnedReply, setPinnedReply] = useState<{ messageId: string; snapshot: SelectionAskSnapshot } | null>(null);
  const replyQuote = composerMode === "chat" && pinnedReply && messages.some(message => message.id === pinnedReply.messageId)
    ? pinnedReply.snapshot
    : null;
  const composerQuote = replyQuote ?? pinnedSelection;

  useEffect(() => {
    setPinnedReply(null);
  }, [sessionKey, explicitConversationId, context?.conversationId, mobilePresentation?.viewIdentity, ownerProfileId]);

  const pinReplySelection = useCallback(() => {
    if (composerMode !== "chat") return false;
    const selection = window.getSelection();
    if (selection?.rangeCount !== 1 || selection.isCollapsed) return false;
    const { startContainer, endContainer } = selection.getRangeAt(0);
    const start = startContainer instanceof Element ? startContainer : startContainer.parentElement;
    const answer = start?.closest("[data-assistant-answer='true']");
    const messageId = answer?.closest<HTMLElement>("[data-assistant-reply-id]")?.dataset.assistantReplyId;
    if (!messageId || !answer?.contains(endContainer) || !panelRef.current?.contains(answer)) return false;
    const snapshot = createSelectionAskSnapshot(selection.toString());
    if (!snapshot) return false;
    setPinnedReply(previous => previous?.messageId === messageId && previous.snapshot.excerpt === snapshot.excerpt
      ? previous
      : { messageId, snapshot });
    return true;
  }, [composerMode]);

  useEffect(() => {
    document.addEventListener("selectionchange", pinReplySelection);
    return () => document.removeEventListener("selectionchange", pinReplySelection);
  }, [pinReplySelection]);

  useEffect(() => {
    if (context?.type !== "document") return;
    const live = context.selection?.trim() ? context.selection : "";
    if (!live) return;
    const next = createSelectionAskSnapshot(live, {
      documentId: context.documentId,
      documentTitle: context.metadata?.title,
      locator: typeof context.position?.pageNumber === "number" && context.position.pageNumber > 0
        ? `Page ${context.position.pageNumber}`
        : undefined,
    });
    if (!next) return;
    setPinnedReply(null);
    setPinnedSelection((prev) => (shouldReseedSelectionSnapshot(prev, next) ? next : prev));
  }, [context?.type, context?.selection, context?.documentId, context?.metadata?.title, context?.position?.pageNumber]);

  useEffect(() => {
    if (isMobileSession) return;
    const onSelectionAsk = (e: Event) => {
      const detail = (e as CustomEvent<SelectionAskEventDetail>).detail;
      if (!detail?.snapshot) return;
      setPinnedReply(null);
      setPinnedSelection((prev) =>
        shouldReseedSelectionSnapshot(prev, detail.snapshot) ? detail.snapshot : prev,
      );
      if (detail.question) {
        setInput(detail.question);
      }
      textareaRef.current?.focus();
    };
    window.addEventListener(SELECTION_ASK_EVENT, onSelectionAsk);
    window.addEventListener("plethora:selection-ask-replay", onSelectionAsk);
    return () => { window.removeEventListener(SELECTION_ASK_EVENT, onSelectionAsk); window.removeEventListener("plethora:selection-ask-replay", onSelectionAsk); };
  }, [isMobileSession]);

  const clearPinnedSelection = useCallback(() => {
    setPinnedSelection(null);
    onClearSelection?.();
  }, [onClearSelection]);

  // The user's live text selection in the source document is offered as the
  // first `#` mention entry when one exists (spec: "asking about a certain
  // portion of text"). It carries exactly the selected text as context.
  // When the highlight is gone, the pinned Ask snapshot keeps serving it.
  const selectionSection = useMemo(() => {
    if (context?.type !== "document") return null;
    const live = context.selection?.trim() ? context.selection : undefined;
    const pinnedExcerpt = pinnedSelection?.excerpt;
    // A new live selection always wins; otherwise the pinned snapshot survives.
    if (live) return createSelectionSection(live, context.documentId);
    if (pinnedExcerpt && (!context.documentId || pinnedSelection.documentId === context.documentId || !pinnedSelection.documentId)) {
      return createSelectionSection(pinnedExcerpt, pinnedSelection.documentId ?? context.documentId);
    }
    return null;
  }, [context?.type, context?.selection, context?.documentId, pinnedSelection]);

  const sectionPicker = useSectionPicker({
    tree: assistantSectionTree,
    flat: assistantSectionFlat,
    query: sectionQuery,
    selectionEntry: selectionSection,
    open: showSectionPopup,
  });

  // Load full document content for section parsing when documentId changes.
  // While the fetch is in flight the section catalog is empty — the popup
  // must say "loading" rather than a false "no sections available".
  const [sectionTextLoading, setSectionTextLoading] = useState(false);
  useEffect(() => {
    if (!context?.documentId || context.extractId || !sectionsArmed || context.sections?.length || (mobilePresentation && !mobilePresentation.visible)) {
      setAssistantFullContent("");
      setSectionTextLoading(false);
      return;
    }
    let mounted = true;
    setSectionTextLoading(true);
    loadDocumentQaText(context.documentId, { getDocument, extractDocumentText })
      .then((content) => {
        if (mounted) {
          setAssistantFullContent(content);
          setSectionTextLoading(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setAssistantFullContent("");
          setSectionTextLoading(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [context?.documentId, context?.sections?.length, sectionsArmed, mobilePresentation?.visible]);

  // Refresh selected section chips when the section catalog finishes loading
  // or resolves outline ranges so token counts and action targets don't stay
  // stuck on an early empty-content outline node.
  useEffect(() => {
    if (selectedSectionNodes.length === 0 || assistantSectionFlat.length === 0) return;
    setSelectedSectionNodes((prev) => {
      let changed = false;
      const next = prev.map((node) => {
        const updated = assistantSectionFlat.find((candidate) => candidate.id === node.id);
        if (
          updated &&
          (updated.content !== node.content ||
            updated.startChar !== node.startChar ||
            updated.endChar !== node.endChar ||
            updated.hasAuthoritativeRange !== node.hasAuthoritativeRange)
        ) {
          changed = true;
          return updated;
        }
        return node;
      });
      return changed ? next : prev;
    });
  }, [assistantSectionFlat, selectedSectionNodes.length]);

  const isThreadContext = useMemo(() => {
    if (!context) return false;
    if (context.content?.includes("[Post 1 by @") || context.content?.includes("X Thread by")) return true;
    if (context.documentId) {
      const doc = useDocumentStore.getState().documents.find((d) => d.id === context.documentId);
      if (doc?.metadata?.xThread || doc?.tags?.includes("thread") || doc?.category === "X Threads") return true;
    }
    return false;
  }, [context]);

  // Clean, human-friendly model name formatter
  const getFriendlyModelName = (providerId: string, rawModelName?: string) => {
    if (isAppleFmAssistantProvider(providerId as AssistantProviderId)) {
      return appleFmProviderLabel;
    }
    if (!rawModelName) {
      if (providerId === "openai") return "GPT-4o";
      if (providerId === "anthropic") return "Claude 3.5 Sonnet";
      if (providerId === "gemini") return "Gemini 3.5 Flash";
      if (providerId === "deepseek") return "DeepSeek Chat";
      if (providerId === "ollama") return "Llama 3.2";
      if (providerId === "openrouter") return "Claude 3.5 Sonnet";
      return "Select Model";
    }

    if (providerId === "custom") {
      return rawModelName.split("/").pop() || rawModelName;
    }

    const modelLower = rawModelName.toLowerCase();
    
    // OpenAI Models
    if (modelLower.includes("gpt-4o-mini")) return "GPT-4o Mini";
    if (modelLower.includes("gpt-4o")) return "GPT-4o";
    if (modelLower.includes("gpt-4-turbo")) return "GPT-4 Turbo";
    if (modelLower.includes("gpt-4")) return "GPT-4";
    if (modelLower.includes("gpt-3.5-turbo")) return "GPT-3.5 Turbo";
    
    // Anthropic Models
    if (modelLower.includes("claude-3-5-sonnet")) return "Claude 3.5 Sonnet";
    if (modelLower.includes("claude-3-5-haiku")) return "Claude 3.5 Haiku";
    if (modelLower.includes("claude-3-opus")) return "Claude 3 Opus";
    if (modelLower.includes("claude-3-sonnet")) return "Claude 3 Sonnet";
    if (modelLower.includes("claude-3-haiku")) return "Claude 3 Haiku";
    
    // OpenRouter / Gemini / DeepSeek mappings
    if (modelLower.includes("gemini-3.5-flash")) return "Gemini 3.5 Flash";
    if (modelLower.includes("gemini-3.5-pro")) return "Gemini 3.5 Pro";
    if (modelLower.includes("google/gemini-2.5-flash")) return "Gemini 2.5 Flash";
    if (modelLower.includes("google/gemini-pro-1.5")) return "Gemini 1.5 Pro";
    if (modelLower.includes("google/gemini-flash-1.5") || modelLower.includes("google/gemini-1.5-flash")) return "Gemini 1.5 Flash";
    if (modelLower.includes("google/gemini-2.5-pro")) return "Gemini 2.5 Pro";
    if (modelLower.includes("google/gemini-2.0-flash")) return "Gemini 2.0 Flash";
    if (modelLower.includes("google/gemini")) return "Gemini Model";
    if (modelLower.includes("deepseek-chat") || modelLower.includes("deepseek/deepseek-chat") || modelLower.includes("deepseek-v3")) return "DeepSeek Chat";
    if (modelLower.includes("deepseek-reasoner")) return "DeepSeek Reasoner";
    if (modelLower.includes("deepseek/deepseek-coder")) return "DeepSeek Coder";
    if (modelLower.includes("meta-llama/llama-3.3-70b")) return "Llama 3.3 70B";
    if (modelLower.includes("meta-llama/llama-3.1-405b")) return "Llama 3.1 405B";
    if (modelLower.includes("openrouter")) return "OpenRouter Model";
    
    // Ollama / Local Models
    if (modelLower.includes("llama3.2")) return "Llama 3.2";
    if (modelLower.includes("llama3.3")) return "Llama 3.3";
    if (modelLower.includes("llama3.1")) return "Llama 3.1";
    if (modelLower.includes("llama3")) return "Llama 3";
    if (modelLower.includes("mistral")) return "Mistral";
    if (modelLower.includes("qwen")) return "Qwen";
    if (modelLower.includes("deepseek")) return "DeepSeek";
    if (modelLower.includes("phi3") || modelLower.includes("phi-3")) return "Phi-3";
    if (modelLower.includes("gemma")) return "Gemma";
    
    // Clean OpenRouter formatting
    if (rawModelName.includes("/")) {
      const parts = rawModelName.split("/");
      const modelPart = parts[parts.length - 1];
      return modelPart
        .split("-")
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
    }
    
    return rawModelName;
  };

  // Provider configuration active status checker
  const getProviderStatus = (providerId: AssistantProviderId): AssistantProviderStatus => {
    if (isAppleFmAssistantProvider(providerId)) {
      return assistantUseAppleFoundation && appleFmAvailable ? "active" : "not-configured";
    }
    const config =
      configuredProvidersList.find(p => p.provider === providerId && p.enabled) ??
      configuredProvidersList.find(p => p.provider === providerId);
    if (!config) return "not-configured";
    if (!config.enabled) return "disabled";
    
    const requiresKey = providerRequiresApiKey(providerId as ConfiguredLLMProvider, config.baseUrl || "");
    const hasKey = config.apiKey && config.apiKey.trim().length > 0;
    
    if (requiresKey && !hasKey) return "key-missing";
    return "active";
  };

  // Open the Gear tab to AI panel directly
  const handleOpenSettingsToAI = () => {
    localStorage.setItem("plethora_settings_initial_tab", "ai");
    
    const tabId = useTabsStore.getState().addTab({
      title: translateRecentFeature("i18nAudit.ui.settings.f49d4b34"),
      icon: <Gear className="w-4 h-4" />,
      type: "settings",
      content: SettingsTab,
      closable: true,
    });
    
    const pane = useTabsStore.getState().findPaneContainingTab(tabId);
    if (pane) {
      useTabsStore.getState().setActiveTab(pane.id, tabId);
    }
  };

  // Share dialog state
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
  const [shareMessage, setShareMessage] = useState<Message | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const activeConversationId = explicitConversationId ?? explicitConversationKey ?? context?.conversationId ?? sessionKey;
  const scrollKey = JSON.stringify([sessionKey, activeConversationId, mobilePresentation?.viewIdentity ?? null, paneId ?? null, tabId ?? null]);
  const conversationScroll = useAssistantConversationScroll(messagesContainerRef, scrollKey, hydratedSessionKey === sessionKey, messages, activeConversationId);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const requireLocalDictation = useSettingsStore(state => state.settings.ai.strictLocalOnly === true);
  const sourceLocalOnly = useDocumentStore(state => state.documents.some(document => (context?.privacyDocumentIds ?? [context?.documentId]).includes(document.id) && document.isLocalOnly));
  const dictation = useComposerDictation({ active: Boolean(mobilePresentation?.visible) && !isLoading, resetKey: `${sessionKey}:${mobilePresentation?.viewIdentity ?? getConversationKey(context)}`,
    text: input, setText: setInput, inputRef: textareaRef, requireOnDevice: requireLocalDictation || sourceLocalOnly });
  const lastContextSignatureRef = useRef<string | null>(null);
  const activeConversationKeyRef = useRef<string>("general");
  const historyDraftRef = useRef("");
  const draftSaveTimerRef = useRef<number | null>(null);
  const pendingDraftSaveRef = useRef<{ key: string; input: string } | null>(null);
  const lastPersistedTranscriptRef = useRef<{
    key: string; messages: Message[]; scope: AssistantScope;
    agentDraft: AgentDraftArtifact | undefined; chatId: string | undefined;
  } | null>(null);
  const flushDraftSave = useCallback(() => {
    if (draftSaveTimerRef.current !== null) {
      window.clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = null;
    }
    const draft = pendingDraftSaveRef.current;
    pendingDraftSaveRef.current = null;
    if (!draft) return;
    const conversations = readStoredConversations();
    const current = conversations[draft.key];
    // Reuse the latest transcript. A background podcast reply or remote
    // conversation update may have landed since the user started typing.
    if (!current || current.input === draft.input) return;
    conversations[draft.key] = { ...current, input: draft.input, updatedAt: Date.now() };
    writeStoredConversations(conversations);
  }, []);

  // Flush the previous conversation before passive hydration reads the new
  // one; the callback uses the captured key, never the new active key.
  useLayoutEffect(() => {
    window.addEventListener("pagehide", flushDraftSave);
    return () => {
      window.removeEventListener("pagehide", flushDraftSave);
      flushDraftSave();
      lastPersistedTranscriptRef.current = null;
    };
  }, [sessionKey, ownerProfileId, flushDraftSave]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [activeMobileChatId, setActiveMobileChatId] = useState<string | undefined>(undefined);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [mobileHistoryEntries, setMobileHistoryEntries] = useState<MobileChatHistoryEntry[]>([]);
  const historyTriggerRef = useRef<HTMLButtonElement>(null);

  // Transient menus belong to the presentation: close them with the sheet.
  useEffect(() => {
    if (mobilePresentation?.visible) return;
    setIsComposerMenuOpen(false);
    setIsModelDropdownOpen(false);
    setMobileHistoryOpen(false);
  }, [mobilePresentation?.visible]);

  // Dictation status no longer occupies a composer row; errors surface as a
  // transient notice while the trigger's live region announces every change.
  useEffect(() => {
    if (!dictation.error) { setDictationNotice(null); return; }
    setDictationNotice(dictation.error);
    const timer = setTimeout(() => setDictationNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [dictation.error]);

  // The mobile composer grows with its content (one line up to ~6 lines).
  useLayoutEffect(() => {
    if (!mobilePresentation) return;
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  }, [input, mobilePresentation]);

  const attachImage = async (file: File) => {
    if (!file.type.startsWith("image/")) return;

    if (file.size > MAX_IMAGE_BYTES) {
      // Show toast-like warning via a temporary system message
      setMessages((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: "system" as const,
          content: `⚠️ Image "${file.name}" exceeds the 10 MB limit and was not attached.`,
          timestamp: Date.now(),
        },
      ]);
      return;
    }

    setAttachedImages((prev) => {
      if (prev.length >= MAX_ATTACHED_IMAGES) {
        setMessages((msgs) => [
          ...msgs,
          {
            id: `sys-${Date.now()}`,
            role: "system" as const,
            content: `⚠️ Maximum ${MAX_ATTACHED_IMAGES} images per message. Remove one to add another.`,
            timestamp: Date.now(),
          },
        ]);
        return prev;
      }
      return prev;
    });

    try {
      let dataUrl = await readFileAsDataUrl(file);

      // Compress if > 1 MB raw data URL length (rough proxy)
      if (dataUrl.length > 1 * 1024 * 1024) {
        dataUrl = await compressImage(dataUrl);
      }

      const image: AttachedImage = {
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        dataUrl,
        fileName: file.name,
        fileSize: file.size,
      };

      setAttachedImages((prev) => {
        if (prev.length >= MAX_ATTACHED_IMAGES) return prev;
        return [...prev, image];
      });
    } catch (err) {
      console.error("Failed to attach image:", err);
      setMessages((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: "system" as const,
          content: `⚠️ Failed to process image "${file.name}".`,
          timestamp: Date.now(),
        },
      ]);
    }
  };

  const removeImage = (id: string) => {
    setAttachedImages((prev) => prev.filter((img) => img.id !== id));
    textareaRef.current?.focus();
  };

  const clearAttachedImages = () => {
    setAttachedImages([]);
  };

  const appleFmProviderLabel = useMemo(() => {
    const label = t("assistant.providerAppleFoundation");
    return label === "assistant.providerAppleFoundation" ? "Apple Intelligence" : label;
  }, [t]);

  const providers = useMemo(() => {
    const list: AssistantProviderOption[] = [
    { 
      id: "openai" as const, 
      name: "OpenAI", 
      icon: Sparkle, 
      color: "text-emerald-500",
      gradient: "from-emerald-500/15 to-teal-500/5 hover:from-emerald-500/20",
      breathingDot: "bg-emerald-500 shadow-[0_0_8px_#10b981]",
    },
    { 
      id: "anthropic" as const, 
      name: "Anthropic", 
      icon: ChatCircle, 
      color: "text-orange-500",
      gradient: "from-orange-500/15 to-amber-500/5 hover:from-orange-500/20",
      breathingDot: "bg-orange-500 shadow-[0_0_8px_#f97316]",
    },
    {
      id: "gemini" as const,
      name: "Gemini",
      icon: Sparkle,
      color: "text-blue-400",
      gradient: "from-blue-400/15 to-indigo-500/5 hover:from-blue-400/20",
      breathingDot: "bg-blue-400 shadow-[0_0_8px_#60a5fa]",
    },
    { 
      id: "ollama" as const, 
      name: "Ollama", 
      icon: Code, 
      color: "text-cyan-500",
      gradient: "from-cyan-500/15 to-blue-500/5 hover:from-cyan-500/20",
      breathingDot: "bg-cyan-500 shadow-[0_0_8px_#06b6d4]",
    },
    {
      id: "openrouter" as const,
      name: "OpenRouter",
      icon: Gear,
      color: "text-purple-500",
      gradient: "from-purple-500/15 to-pink-500/5 hover:from-purple-500/20",
      breathingDot: "bg-purple-500 shadow-[0_0_8px_#a855f7]",
    },
    {
      id: "deepseek" as const,
      name: "DeepSeek",
      icon: Waves,
      color: "text-blue-500",
      gradient: "from-blue-500/15 to-sky-500/5 hover:from-blue-500/20",
      breathingDot: "bg-blue-500 shadow-[0_0_8px_#3b82f6]",
    },
    {
      id: "custom" as const,
      name: configuredProvidersList.find((p) => p.provider === "custom" && p.enabled)?.name || "Custom",
      icon: Gear,
      color: "text-teal-500",
      gradient: "from-teal-500/15 to-emerald-500/5 hover:from-teal-500/20",
      breathingDot: "bg-teal-500 shadow-[0_0_8px_#14b8a6]",
    },
    ];

    for (const config of configuredProvidersList) {
      if (!config.enabled || !isSubscriptionProvider(config.provider)) continue;
      list.push({ id: config.provider, name: SUBSCRIPTION_NAMES[config.provider], icon: Sparkle,
        color: "text-primary", gradient: "", breathingDot: "bg-primary" });
    }

    if (assistantUseAppleFoundation && appleFmAvailable) {
      list.push({
        id: APPLE_FM_ASSISTANT_PROVIDER,
        name: appleFmProviderLabel,
        icon: Sparkle,
        color: "text-slate-500",
        gradient: "from-slate-500/15 to-zinc-500/5 hover:from-slate-500/20",
        breathingDot: "bg-slate-500 shadow-[0_0_8px_#64748b]",
      });
    }

    return list;
  }, [appleFmAvailable, appleFmProviderLabel, assistantUseAppleFoundation, configuredProvidersList]);

  useEffect(() => {
    onInputHoverChange?.(isInputFocused || isInputHovered);
  }, [isInputFocused, isInputHovered, onInputHoverChange]);

  useEffect(() => {
    if (panelStorageReady) return;
    let cancelled = false;
    void loadAssistantConversationsFromSqliteOnce().then(() => {
      if (!cancelled) setPanelStorageReady(true);
    });
    return () => { cancelled = true; };
  }, [panelStorageReady]);

  useEffect(() => {
    if (!panelStorageReady) return;
    requestEpochRef.current += 1;
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    setPendingReply(undefined);
    actionFlightRef.current = null;
    // A conversation switch stops the run: its frozen envelope belongs to the
    // previous conversation and can never append here or trigger fallback.
    agentAbortRef.current?.abort();
    agentAbortRef.current = null;
    agentRunTokenRef.current = null;
    agentFrozenSignatureRef.current = null;
    setAgentProgress(null);
    setAgentCloudRetry(null);
    setAgentNotice(null);
    setAgentSourceDocs([]);
    setAgentScope(undefined);
    setAgentRevokedSourceIds([]);
    activeConversationKeyRef.current = sessionKey;
    podcastAttemptRef.current = null;
    const allStored = readStoredConversations();
    let stored = allStored[sessionKey];
    if (!stored || stored.messages.length === 0) {
      const siblingKey = getSiblingDocumentVideoKey(context, sessionKey);
      if (siblingKey && allStored[siblingKey]?.messages.length) {
        stored = allStored[siblingKey];
      }
    }
    setHydratedSessionKey(sessionKey);
    const activePodcastAttempt = isPodcastSession ? getPodcastEpisodeAttempt(sessionKey) : undefined;
    const hasLivePodcastAttempt = Boolean(activePodcastAttempt && activePodcastAttempt.ownerProfileId === ownerProfileId);
    setIsLoading(hasLivePodcastAttempt);
    let storedMessages = stored?.messages ?? [];
    if (isPodcastSession && !hasLivePodcastAttempt && storedMessages.some((message) => message.podcastTurn?.status === "pending")) {
      storedMessages = storedMessages.map((message) => message.podcastTurn?.status === "pending"
        ? { ...message, podcastTurn: { ...message.podcastTurn, status: "interrupted" } }
        : message);
      const existing = stored;
      if (existing) {
        const conversations = readStoredConversations();
        conversations[sessionKey] = { ...existing, messages: storedMessages, updatedAt: Date.now() };
        writeStoredConversations(conversations);
      }
    }
    // Restore the optional agent artifact as a STOPPED draft. It is never
    // auto-executed; the proposals component revalidates sources on mount.
    let restoredMessages = storedMessages;
    if (stored?.agentDraft) {
      const { runId, candidates } = stored.agentDraft;
      const hydrated = hydrateAgentDraftArtifact(stored.agentDraft);
      const saved = Object.fromEntries(hydrated.savedIds);
      const accepted = [...hydrated.accepted];
      const alreadyShown = storedMessages.some((message) => message.agentRun?.runId === runId);
      if (alreadyShown) {
        restoredMessages = storedMessages.map((message) =>
          message.agentRun?.runId === runId
            ? {
                ...message,
                agentRun: {
                  ...message.agentRun,
                  restored: true,
                  partial: true,
                  savedIds: saved,
                  acceptedProposalIds: accepted,
                },
              }
            : message
        );
      } else if (candidates.length > 0) {
        restoredMessages = [
          ...storedMessages,
          {
            id: `agent-restored-${runId}`,
            role: "assistant" as const,
            content: t("assistant.agent.restored"),
            timestamp: Date.now(),
            agentRun: {
              runId,
              conversationId: stored.agentDraft.conversationId,
              intent: stored.agentDraft.intent,
              scope: stored.agentDraft.scope,
              sources: stored.agentDraft.sources,
              selection: stored.agentDraft.selection,
              sectionTitle: stored.agentDraft.sectionTitle,
              proposals: hydrated.proposals,
              provider: "unknown",
              modelClass: "full",
              capabilityRevision: "restored",
              endReason: stored.agentDraft.endReason,
              explanation: stored.agentDraft.explanation,
              partial: true,
              restored: true,
              savedIds: saved,
              acceptedProposalIds: accepted,
            },
          },
        ];
      }
    }
    setMessages(restoredMessages);
    setAgentDraft(stored?.agentDraft);
    setScope(stored?.scope ?? "chat");
    setInput(stored?.input ?? "");
    setActiveMobileChatId(isMobileSession ? stored?.chatId : undefined);
    setMobileHistoryOpen(false);
    historyDraftRef.current = stored?.input ?? "";
    setHistoryIndex(null);
    lastContextSignatureRef.current = null;
    clearAttachedImages();
  }, [sessionKey, isPodcastSession, ownerProfileId, panelStorageReady]);

  useEffect(() => {
    if (!panelStorageReady || !isTauri() || isMobileSession) return;
    let cancelled = false;
    void loadAssistantConversationsFromSqliteOnce().then((sqliteMap) => {
      if (cancelled || !sqliteMap) return;
      const localMap = readStoredConversations();
      let changed = false;
      const merged: StoredConversationMap = { ...localMap };
      for (const [key, sqliteConv] of Object.entries(sqliteMap)) {
        const localConv = merged[key];
        const changedSinceHydrationStarted =
          conversationRevision(key) !== (sqliteHydrationRevisionsAtStart.get(key) ?? 0);
        if (changedSinceHydrationStarted) continue;
        if (!localConv || sqliteConv.updatedAt > localConv.updatedAt) {
          merged[key] = sqliteConv;
          changed = true;
        }
      }
      if (changed) {
        writeStoredConversations(merged, { skipSqlite: true });
      }
      const activeKey = activeConversationKeyRef.current;
      const siblingKey = getSiblingDocumentVideoKey(context, activeKey);
      const restored =
        merged[activeKey] ??
        (siblingKey && merged[siblingKey]?.messages.length ? merged[siblingKey] : undefined);
      const activeChangedSinceHydrationStarted =
        conversationRevision(activeKey) !== (sqliteHydrationRevisionsAtStart.get(activeKey) ?? 0);
      if (restored && !activeChangedSinceHydrationStarted) {
        setMessages((prev) => (prev.length === 0 ? restored.messages : prev));
        setScope((prev) => (prev === "chat" && restored.scope ? restored.scope : prev));
        if (!isInputFocused) {
          setInput((prev) => (prev.length === 0 ? restored.input : prev));
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [sessionKey, isMobileSession, isInputFocused, panelStorageReady]);

  useEffect(() => {
    if (hydratedSessionKey !== sessionKey) return;
    const key = activeConversationKeyRef.current;
    const chatId = isMobileSession ? activeMobileChatId : undefined;
    const last = lastPersistedTranscriptRef.current;
    if (!isMobileSession && last?.key === key && last.messages === messages &&
        last.scope === scope && last.agentDraft === agentDraft && last.chatId === chatId) {
      pendingDraftSaveRef.current = { key, input };
      if (draftSaveTimerRef.current !== null) window.clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = window.setTimeout(flushDraftSave, ASSISTANT_DRAFT_SAVE_MS);
      return;
    }

    // A transcript/action change still saves immediately with the latest draft.
    if (draftSaveTimerRef.current !== null) window.clearTimeout(draftSaveTimerRef.current);
    draftSaveTimerRef.current = null;
    pendingDraftSaveRef.current = null;
    const conversations = readStoredConversations();
    conversations[key] = {
      messages: messages.slice(-MAX_STORED_MESSAGES),
      scope,
      input,
      updatedAt: Date.now(),
      agentDraft,
      ...(chatId ? { chatId } : {}),
    };
    writeStoredConversations(conversations);
    lastPersistedTranscriptRef.current = { key, messages, scope, agentDraft, chatId };
  }, [messages, input, scope, agentDraft, activeMobileChatId, hydratedSessionKey, sessionKey, isMobileSession, flushDraftSave]);

  // When a conversation arrives from another device, reload the active
  // conversation from localStorage (the entity already wrote it there) so the
  // chat mirrors across devices in near-real-time. Guarded so we don't clobber
  // an in-flight interaction: skip while a request is loading, or when the
  // input is focused+dirty (the user is mid-typing) and the remote key matches.
  useEffect(() => {
    if (isMobileSession) return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { key?: string } | undefined;
      const activeKey = activeConversationKeyRef.current;
      if (detail?.key && detail.key !== activeKey) return;
      if (isLoading) return;
      if (isInputFocused && input.trim().length > 0) return;
      const stored = readStoredConversations()[activeKey];
      setMessages(stored?.messages ?? []);
      // Don't overwrite a dirty input draft with the remote draft.
      if (!isInputFocused) setInput(stored?.input ?? "");
    };
    window.addEventListener("plethora:synced-conversation", handler);
    window.addEventListener("plethora:synced-conversation-deleted", handler);
    return () => {
      window.removeEventListener("plethora:synced-conversation", handler);
      window.removeEventListener("plethora:synced-conversation-deleted", handler);
    };
  }, [isLoading, isInputFocused, input, isMobileSession]);

  useEffect(() => {
    persistAssistantProvider(selectedProvider);
  }, [selectedProvider]);

  // Sync external provider prop
  useEffect(() => {
    if (externalSelectedProvider && externalSelectedProvider !== selectedProvider) {
      setSelectedProvider(externalSelectedProvider);
    }
  }, [externalSelectedProvider]);

  useEffect(() => {
    let isActive = true;
    getAppMCPTools()
      .then((tools) => {
        if (isActive) {
          setAvailableTools(tools);
        }
      })
      .catch((error) => {
        console.error("Failed to load assistant tools:", error);
      });
    return () => {
      isActive = false;
    };
  }, []);

  // Paste handler on input container (not textarea — textarea doesn't fire paste for images)
  useEffect(() => {
    const container = inputContainerRef.current;
    if (!container) return;

    const handlePaste = (e: ClipboardEvent) => {
      if (isLoading) return;
      const items = e.clipboardData?.items;
      if (!items) return;

      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) attachImage(file);
          return;
        }
      }
      // Let text paste propagate normally
    };

    container.addEventListener("paste", handlePaste);
    return () => container.removeEventListener("paste", handlePaste);
  }, [isLoading, attachedImages.length]);

  // Drag-and-drop handler on input container
  useEffect(() => {
    const container = inputContainerRef.current;
    if (!container) return;

    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer?.types.some((t) => t === "Files")) {
        setIsDragOver(true);
      }
    };

    const handleDragLeave = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
    };

    const handleDrop = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      if (isLoading) return;

      const files = Array.from(e.dataTransfer?.files ?? []);
      for (const file of files) {
        if (file.type.startsWith("image/")) {
          attachImage(file);
        }
      }
    };

    container.addEventListener("dragover", handleDragOver);
    container.addEventListener("dragleave", handleDragLeave);
    container.addEventListener("drop", handleDrop);
    return () => {
      container.removeEventListener("dragover", handleDragOver);
      container.removeEventListener("dragleave", handleDragLeave);
      container.removeEventListener("drop", handleDrop);
    };
  }, [isLoading, attachedImages.length]);

  // Add context message when context changes
  useEffect(() => {
    if (context && appendContextMessages && !isMobileSession) {
      const signature = `${context.type}:${context.contextKey ?? context.documentId ?? ""}:${context.url ?? ""}`;
      if (lastContextSignatureRef.current === signature) {
        return;
      }
      lastContextSignatureRef.current = signature;
      const contextMessage: Message = {
        id: `context-${Date.now()}`,
        role: "system",
        content: getContextMessage(context),
        timestamp: Date.now(),
      };
      setMessages((prev) => {
        if (
          prev.length > 0 &&
          prev[prev.length - 1].role === "system" &&
          prev[prev.length - 1].content === contextMessage.content
        ) {
          return prev;
        }
        return [...prev, contextMessage];
      });
    }
  }, [context]);

  const getContextMessage = (ctx: AssistantContext): string => {
    switch (ctx.type) {
      case "document": {
        const title = ctx.metadata?.title;
        const base = title
          ? `📄 ${title}`
          : `📄 Viewing document${ctx.documentId ? ` (ID: ${ctx.documentId})` : ""}`;
        let msg = `${base}${ctx.position?.pageNumber ? ` • Page ${ctx.position.pageNumber}` : ""}${typeof ctx.position?.scrollPercent === "number" ? ` • ${ctx.position.scrollPercent.toFixed(1)}%` : ""}${ctx.selection ? `. Selected text: "${ctx.selection.slice(0, 100)}..."` : ""}`;
        if (selectedSectionNodes.length > 0) {
          const focusLabels = selectedSectionNodes
            .map((n) => (n.breadcrumb.length > 0 ? `${n.breadcrumb.join(" > ")} > ${n.title}` : n.title))
            .join(", ");
          const tokens = selectedSectionNodes.map((n) => Math.ceil(n.content.length / 4)).reduce((a, b) => a + b, 0);
          msg += ` • Focused: ${focusLabels} (${tokens} tokens)`;
        }
        return msg;
      }
      case "web": {
        const title = ctx.metadata?.title;
        const base = title ? `🌐 ${title}` : `🌐 Browsing: ${ctx.url || "Unknown page"}`;
        return `${base}${ctx.selection ? `. Selected text: "${ctx.selection.slice(0, 100)}..."` : ""}`;
      }
      case "video":
        return `🎬 Watching video: ${ctx.metadata?.title || ctx.metadata?.videoId || "Unknown"}${typeof ctx.position?.currentTime === "number" ? ` • ${formatDuration(ctx.position.currentTime)}` : ""}${ctx.metadata?.duration ? ` / ${formatDuration(ctx.metadata.duration)}` : ""}${ctx.selection ? `. Selected text: "${ctx.selection.slice(0, 100)}..."` : ""}`;
      default:
        return "General context - Ready to help";
    }
  };

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const hours = Math.floor(mins / 60);
    if (hours > 0) {
      return `${hours}:${(mins % 60).toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    }
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const actionResolution = useMemo(() => resolveActionTargets({ context, pin: pinnedSelection, sections: selectedSectionNodes,
    messages, manual: manualActionTarget,
    revision: useDocumentStore.getState().documents.find(d => d.id === context?.documentId)?.contentHash,
  }), [context, pinnedSelection, selectedSectionNodes, messages, manualActionTarget]);
  const actionOwner = actionSourceIdentity(context);
  const actionProvider = effectiveProviderId ? configuredProvidersList.find(p => p.id === effectiveProviderId)
    : configuredProvidersList.find(provider => provider.provider === effectiveProvider && provider.enabled);
  const actionProviderReady = isAppleFmAssistantProvider(effectiveProvider)
    ? assistantUseAppleFoundation && appleFmAvailable
    : Boolean(actionProvider?.enabled && (!providerRequiresApiKey(actionProvider.provider, actionProvider.baseUrl) || actionProvider.apiKey?.trim()));
  const closeActionsMenu = useCallback(() => {
    setActionsMenuOpen(false); setIsComposerMenuOpen(false);
    (actionMoreRef.current ?? composerAddRef.current)?.focus();
  }, [menuStartsAtActions]);
  useEffect(() => {
    setManualActionTarget(undefined);
    setMessages(prev => prev.map(m => m.quiz && m.action?.target.owner !== actionOwner ? { ...m, quiz: { ...m.quiz, retired: true } } : m));
  }, [actionOwner]);
  useAssistantMenuDismissal(actionsMenuOpen, desktopActionsRef, actionMoreRef, closeActionsMenu);
  useAssistantActionMenuBounds(actionsMenuOpen, desktopActionsRef, actionMoreRef, panelRef);

  interface AssistantSubmitRequest {
    action?: ActionEnvelope;
    requestContent: string;
    displayContent?: string;
    images?: AttachedImage[];
    conversationHistoryOverride?: Message[];
    sourceContentOverride?: string;
    replyQuote?: string;
    capturedDocumentContext?: CapturedDocumentContext;
    skipMemoryExtraction?: boolean;
    skipLocalCommands?: boolean;
    originatingMessageId?: string;
    restoreInputOnError?: string;
    reuseUserMessageId?: string;
  }

  const isCurrentPanelEpoch = (token: string) => token === `${activeConversationKeyRef.current}:${requestEpochRef.current}`;
  const isCurrentRequest = (token: string) => {
    if (!isCurrentPanelEpoch(token)) return false;
    if (!isPodcastSession) return true;
    const attemptId = podcastAttemptRef.current;
    if (attemptId) return isCurrentPodcastEpisodeAttempt(
      sessionKey,
      attemptId,
      "local",
    );
    return !getPodcastEpisodeAttempt(sessionKey);
  };

  const appendMessagesIfSameConversation = (
    conversationKeyAtStart: string,
    updater: (prev: Message[]) => Message[],
  ) => {
    if (isPodcastSession) {
      if (!isCurrentRequest(conversationKeyAtStart)) return;
      const stored = readStoredConversations()[sessionKey];
      const nextMessages = updater(stored?.messages ?? messages)
        .map((message) => message.scope ? message : { ...message, scope });
      updateStoredPodcastConversation(sessionKey, (conversation) => ({ ...conversation, messages: nextMessages }));
      setMessages(nextMessages);
      return;
    }
    setMessages((prev) => {
      if (!isCurrentRequest(conversationKeyAtStart)) return prev;
      return updater(prev).map((message) => message.scope ? message : { ...message, scope });
    });
  };

  const requestInFlight = () =>
    isLoading ||
    actionFlightRef.current !== null ||
    (isPodcastSession && Boolean(getPodcastEpisodeAttempt(sessionKey)));
  const submitAssistantRequest = async (request: AssistantSubmitRequest) => {
    if (requestInFlight()) return;
    const flightId = crypto.randomUUID();
    const controller = new AbortController();
    chatAbortRef.current?.abort();
    chatAbortRef.current = controller;
    actionFlightRef.current = flightId;
    let action = request.action;

    const conversationKeyAtStart = `${activeConversationKeyRef.current}:${requestEpochRef.current}`;
    setPendingReply({ attemptId: flightId, conversationKey: conversationKeyAtStart, text: "", stage: "preparing" });
    const reusedUserMessage = request.reuseUserMessageId
      ? messages.find((message) => message.id === request.reuseUserMessageId)
      : undefined;
    const messageId = reusedUserMessage?.id ?? `user-${Date.now()}`;
    const ownsPodcastTurn = isPodcastSession && !request.requestContent.trim().startsWith("/");
    const podcastAttempt = ownsPodcastTurn
      ? beginPodcastEpisodeAttempt({
          conversationId: sessionKey,
          userMessageId: messageId,
          ownerProfileId: "local",
          originViewId: podcastViewIdRef.current,
        })
      : null;
    if (ownsPodcastTurn && !podcastAttempt) {
      actionFlightRef.current = null;
      setInput(request.requestContent);
      setIsLoading(Boolean(getPodcastEpisodeAttempt(sessionKey)));
      return;
    }
    if (podcastAttempt) podcastAttemptRef.current = podcastAttempt.id;
    toolExecutionContextRef.current = request.capturedDocumentContext
      ?? captureDocumentContext(context?.documentId, assistantDocumentTitle);

    if (request.originatingMessageId) {
      setFlashcardGeneratingMessageId(request.originatingMessageId);
    }

    const turnContext = actionTurnContext(action) ?? (isMobileSession ? context?.snapshotForSubmit?.() ?? context : context);
    const pdfPageSource = action?.target.kind === "sections" || action?.target.kind === "document"
      ? context?.getPdfPageSource?.()
      : undefined;
    const turnProvenance = actionProvenance(action) ?? (isMobileSession ? mergeAssistantProvenance(assistantSourceProvenance(turnContext), messages.map(m => m.provenance)) : undefined);
    const initialProviderSnapshot = useLLMProvidersStore.getState().providers.map(provider => ({ ...provider }));
    const initialModel = (
      effectiveProviderId
        ? initialProviderSnapshot.find((p) => p.id === effectiveProviderId)
        : initialProviderSnapshot.find((p) => p.provider === effectiveProvider && p.enabled) ??
          initialProviderSnapshot.find((p) => p.provider === effectiveProvider)
    )?.model;
    const hasImages = (request.images?.length ?? 0) > 0;
    const userMessage: Message = {
      ...(reusedUserMessage ?? {}),
      action,
      scope: action?.scope,
      provenance: turnProvenance,
      id: messageId,
      role: "user",
      content: request.displayContent ?? request.requestContent,
      timestamp: Date.now(),
      images: hasImages ? [...(request.images ?? [])] : undefined,
      ...(podcastAttempt ? { podcastTurn: { attemptId: podcastAttempt.id, status: "pending" as const } } : {}),
    };

    appendMessagesIfSameConversation(conversationKeyAtStart, (prev) => reusedUserMessage
      ? prev.map((message) => message.id === messageId ? userMessage : message)
      : [...prev, userMessage]);
    if (podcastAttempt) {
      updateStoredPodcastConversation(sessionKey, (conversation) => ({ ...conversation, input: "", scope }));
    }
    let userInput = request.requestContent;
    setIsLoading(true);

    try {
      const captured = toolExecutionContextRef.current;
      const sourceEnvelope = captured.sourceEnvelope ?? (!request.capturedDocumentContext ? turnContext?.sourceEnvelope : undefined)
        ?? await resolveAssistantSource({ documentId: captured.documentId, extractId: !request.capturedDocumentContext ? turnContext?.extractId : undefined,
          contextKey: !request.capturedDocumentContext ? turnContext?.contextKey : undefined });
      if (controller.signal.aborted || !isCurrentRequest(conversationKeyAtStart)) return;
      toolExecutionContextRef.current = Object.freeze({ ...captured, documentId: sourceEnvelope?.documentId,
        sourceEnvelope, acceptanceId: flightId });
      if (action) {
        const allStoreProviders = useLLMProvidersStore.getState().providers;
        const actionProviderRow = effectiveProviderId
          ? allStoreProviders.find((p) => p.id === effectiveProviderId)
          : allStoreProviders.find((p) => p.provider === effectiveProvider && p.enabled) ??
            allStoreProviders.find((p) => p.provider === effectiveProvider);
        action = await resolveActionEnvelope(action, effectiveProvider, actionProviderRow, {
          pdfPageSource, signal: controller.signal,
        });
        if (!isCurrentRequest(conversationKeyAtStart)) return;
        userInput = buildActionPrompt(action, locale);
        appendMessagesIfSameConversation(conversationKeyAtStart, prev => prev.map(m => m.id === userMessage.id ? { ...m, action } : m));
      }
      if (!request.skipLocalCommands) {
        if (userInput === "/help") {
          const toolsList = getAvailableTools()
            .map((tool) => `• **${tool.name}** - ${tool.description}`)
            .join("\n");
          const helpMessage: Message = {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            content: `**Available Commands:**

/help - Show this help message
/tools - List available tools
/20rules - Formulate atomic flashcards following the 20 Rules of Knowledge Formulation (Minimum Information Principle, clozes, anti-interference)
/clear - Clear conversation

**Available Tools:**
${toolsList || "No tools available."}

**What I can do:**
- Answer questions about your documents (content is automatically provided)
- Create flashcards from the current document
- Create extracts from important passages
- Summarize and explain concepts

**Example prompts:**
- "/20rules" - Create atomic flashcards following the 20 Rules of Knowledge Formulation
- "Create 5 flashcards from this paper" - I'll extract key concepts and make Q&A or cloze cards
- "Summarize the main points" - I'll summarize the document content
- "What is the author's argument?" - I'll analyze the provided content
- "Save this quote as an extract" - I'll create an extract

**Tool Calls:**
When you ask me to create flashcards or extracts, I'll use tool calls like:
\`\`\`tool_calls
{"tool_calls":[{"name":"create_qa_card","arguments":{"question":"...","answer":"..."}}]}
\`\`\``,
            timestamp: Date.now(),
          };
          appendMessagesIfSameConversation(conversationKeyAtStart, (prev) => [...prev, helpMessage]);
          return;
        }

        if (userInput === "/tools") {
          const tools = getAvailableTools();
          const toolsList = tools.map((tool) => `• **${tool.name}** - ${tool.description}`).join("\n");
          const toolsMessage: Message = {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            content: `**Available Tools:**\n\n${toolsList}`,
            timestamp: Date.now(),
          };
          appendMessagesIfSameConversation(conversationKeyAtStart, (prev) => [...prev, toolsMessage]);
          return;
        }

        if (userInput === "/clear") {
          if (isCurrentRequest(conversationKeyAtStart)) {
            setPinnedReply(null);
            setMessages([]);
          }
          return;
        }

        if (isTwentyRulesCommand(userInput)) {
          const stripped = stripTwentyRulesCommand(userInput);
          const hasContext = !!(
            context?.content ||
            context?.documentId ||
            context?.selection ||
            selectedSectionNodes.length > 0
          );
          if (!hasContext && !stripped && !request.sourceContentOverride) {
            const rulesReminderMessage: Message = {
              id: `assistant-${Date.now()}`,
              role: "assistant",
              content: `${getTwentyRulesReminderMarkdown()}\n\n---\n💡 **Usage:** Open a document, chapter, or select text, then type \`/20rules\` (or click the **/20rules** button) to formulate atomic, high-retention flashcards adhering to spaced repetition best practices.`,
              timestamp: Date.now(),
            };
            appendMessagesIfSameConversation(conversationKeyAtStart, (prev) => [...prev, rulesReminderMessage]);
            return;
          }
        }


      }

      const filteredHistory = request.conversationHistoryOverride
        ?? messages.filter((m) => m.role === "user" || m.role === "assistant");

      const contextData = {
        currentContext: turnContext,
        conversationHistory: filteredHistory,
        availableTools: getAvailableTools(),
        currentUserImages: userMessage.images,
        subscriptionDiagramQuestion: !action && !podcastAttempt && !request.sourceContentOverride &&
          !request.replyQuote && userInput === request.requestContent ? userInput : undefined,
        providerSnapshot: initialProviderSnapshot,
        currentProvider: effectiveProvider,
        currentModel: initialModel,
        sourceContentOverride: action?.target.content ?? request.sourceContentOverride,
        replyQuote: request.replyQuote,
        action,
        turnProvenance,
        signal: controller.signal,
        onProgress: (stage: "sources" | "model" | "tools" | "validation") => {
          if (controller.signal.aborted || !isCurrentRequest(conversationKeyAtStart) || (podcastAttempt && !isPodcastEpisodeOriginViewAttached(sessionKey, podcastViewIdRef.current))) return;
          setPendingReply((current) => current?.attemptId === flightId ? { ...current, stage } : current);
        },
        onPreview: (text: string) => {
          if (controller.signal.aborted || !isCurrentRequest(conversationKeyAtStart) || (podcastAttempt && !isPodcastEpisodeOriginViewAttached(sessionKey, podcastViewIdRef.current))) return;
          setPendingReply((current) => current?.attemptId === flightId ? { ...current, text } : current);
        },
      };

      const isTwentyRules = isTwentyRulesCommand(userInput);
      const response = await callLLM(
        userInput,
        contextData,
        isTwentyRules,
        Boolean(action || request.sourceContentOverride || podcastAttempt),
      );
      if (request.sourceContentOverride && response.content.startsWith("Error calling LLM:")) {
        throw new Error(response.content.replace(/^Error calling LLM:\s*/, ""));
      }
      if (controller.signal.aborted || !isCurrentRequest(conversationKeyAtStart)) return;
      const parsedResponse = parseAssistantThinking(response.content);
      const { cleanedContent, toolCalls, quiz } = parseSubmittedActionReply(parsedResponse.answer, availableTools, action);
      if (!allowsChatCardCreation(userInput) && action?.actionId !== "flashcards") {
        for (const call of toolCalls) if (CARD_CREATION_TOOL_NAMES.has(call.name) || call.name === "create_deck") call.parameters = { ...call.parameters, preview_only: true };
      }

      if (response.imagesStripped && response.modelName) {
        const warningMessage: Message = {
          id: `sys-${Date.now()}`,
          role: "system",
          content: `⚠️ ${response.modelName} doesn't support images. Sent text only. Switch to a vision-capable model to include images.`,
          timestamp: Date.now(),
        };
        appendMessagesIfSameConversation(conversationKeyAtStart, (prev) => [...prev, warningMessage]);
      }

      const displayContent = cleanedContent || (toolCalls.length > 0 ? "Running tool calls..." : parsedResponse.answer);
      const assistantMessage: Message = {
        action,
        scope: action?.scope,
        quiz,
        provenance: turnProvenance,
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: quiz?.question ?? displayContent,
        thinking: quiz ? undefined : parsedResponse.thinking || undefined,
        timestamp: Date.now(),
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
        sourceContext: response.sourceContext,
        pdfPageCitations: response.pdfPageCitations,
        diagnostics: response.diagnostics,
        sourceCoverage: response.sourceCoverage,
      };

      if (podcastAttempt) {
        setMessages(completeStoredPodcastTurn(sessionKey, userMessage.id, podcastAttempt.id, assistantMessage));
      } else {
        appendMessagesIfSameConversation(conversationKeyAtStart, (prev) => [...prev, assistantMessage]);
      }

      const podcastOriginAttached = !podcastAttempt || isPodcastEpisodeOriginViewAttached(sessionKey, podcastViewIdRef.current);
      if (!action && !request.skipMemoryExtraction && useSettingsStore.getState().settings.ai.memoryEnabled && podcastOriginAttached) {
        const chatHistory = [...messages, userMessage, assistantMessage].map((m) => {
          let mappedRole: "System" | "User" | "Assistant" = "System";
          if (m.role === "user") mappedRole = "User";
          else if (m.role === "assistant") mappedRole = "Assistant";
          return {
            role: mappedRole,
            content: m.content,
          };
        });
        invokeCommand("update_memory_from_chat", { messages: chatHistory }).catch((e) => {
          console.warn("Failed to update memory in background:", e);
        });
      }

      if (toolCalls.length > 0 && isCurrentRequest(conversationKeyAtStart) && podcastOriginAttached) {
        const results = await executeToolCalls(assistantMessage.id, toolCalls, response.sourceContext, () =>
          isCurrentRequest(conversationKeyAtStart) && (!podcastAttempt || isPodcastEpisodeOriginViewAttached(sessionKey, podcastViewIdRef.current)));
        const confirmation = buildConfirmationMessage(results);
        if (confirmation && (!podcastAttempt || isPodcastEpisodeOriginViewAttached(sessionKey, podcastViewIdRef.current))) {
          const confirmationMessage: Message = {
            id: `assistant-confirm-${Date.now()}`,
            role: "assistant",
            content: confirmation,
            timestamp: Date.now(),
          };
          appendMessagesIfSameConversation(conversationKeyAtStart, (prev) => [...prev, confirmationMessage]);
        }
      }
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) return;
      const errorText = error instanceof Error ? error.message : String(error);
      if (podcastAttempt && isCurrentRequest(conversationKeyAtStart)) {
        updateStoredPodcastTurnStatus(sessionKey, userMessage.id, podcastAttempt.id, "failed", errorText);
      }
      if (request.restoreInputOnError !== undefined && isCurrentRequest(conversationKeyAtStart)) {
        setInput(request.restoreInputOnError);
        historyDraftRef.current = request.restoreInputOnError;
      }
      const errorMessage: Message = {
        action,
        actionError: Boolean(action),
        generationFailure: libraryGenerationFailureContext(error),
        id: `error-${Date.now()}`,
        role: "system",
        content: libraryGenerationFailureMessage(error) ?? `Error: ${error instanceof ContextActionError ? t(error.key) : error instanceof Error ? error.message : "Failed to get response"}`,
        timestamp: Date.now(),
      };
      appendMessagesIfSameConversation(conversationKeyAtStart, (prev) => [...prev, errorMessage]);
    } finally {
      if (chatAbortRef.current === controller) chatAbortRef.current = null;
      setPendingReply((current) => current?.attemptId === flightId ? undefined : current);
      if (actionFlightRef.current === flightId) actionFlightRef.current = null;
      if (podcastAttempt) {
        const activeAttempt = getPodcastEpisodeAttempt(sessionKey);
        if (activeAttempt?.id === podcastAttempt.id) {
          if (!isCurrentRequest(conversationKeyAtStart)) {
            updateStoredPodcastTurnStatus(sessionKey, userMessage.id, podcastAttempt.id, "interrupted");
          }
          finishPodcastEpisodeAttempt(sessionKey, podcastAttempt.id);
          notifyPodcastConversationChanged(sessionKey);
        }
        if (podcastAttemptRef.current === podcastAttempt.id) podcastAttemptRef.current = null;
      }
      if (isCurrentPanelEpoch(conversationKeyAtStart)) {
        toolExecutionContextRef.current = {};
        setFlashcardGeneratingMessageId(null);
        setIsLoading(false);
        if (!request.action && !request.sourceContentOverride) setSelectedSectionNodes([]);
      }
    }
  };

  const runContextAction = (id: ActionId, target: ActionTarget, parameters: ActionParameters = {}, captured?: ActionEnvelope) => {
    if (isLoading || actionFlightRef.current) return;
    const definition = CONTEXT_ACTIONS.find(a => a.id === id)!;
    const reason = captured ? (!actionProviderReady ? 'noProvider' : undefined) : actionBlockReason(definition, { target, fullTarget: target.kind === 'document' ? target : actionResolution.fullTarget, scope, providerReady: actionProviderReady, cardToolsReady: availableTools.some(tool => CARD_ACTION_TOOLS.has(tool.name)), mismatch: actionResolution.mismatch });
    if (reason) { toast.info(t(`assistant.actions.${reason}`)); return; }
    const action = captured ?? captureAction(id, target, scope, { language: locale, ...parameters });
    closeActionsMenu();
    void submitAssistantRequest({ action, requestContent: buildActionPrompt(action, locale),
      displayContent: `${t(`assistant.actions.${id === 'summarize' && target.kind === 'conversation' ? 'recap' : id}`)} · ${labelActionTarget(target)}`,
      conversationHistoryOverride: [], capturedDocumentContext: { ...captureDocumentContext(target.documentId, target.title), isolated: true },
      skipLocalCommands: true, skipMemoryExtraction: true,
    });
  };
  const stopAssistantTurn = () => {
    if (isPodcastSession) {
      stopPodcastTurn();
      return;
    }
    const action = [...messages].reverse().find(m => m.role === 'user')?.action;
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    setPendingReply(undefined);
    requestEpochRef.current += 1; actionFlightRef.current = null; setIsLoading(false);
    if (action) setMessages(prev => [...prev, { id: `stopped-${Date.now()}`, role: 'system', content: t('assistant.actions.stopped'), action, actionError: true, timestamp: Date.now() }]);
  };

  const handleSendMessage = async () => {
    if ((!input.trim() && attachedImages.length === 0) || isLoading) return;
    if (composerMode === "agent") {
      await handleSendAgentMessage();
      return;
    }

    const userInput = input;
    const images = attachedImages.length > 0 ? [...attachedImages] : undefined;
    setInput("");
    historyDraftRef.current = "";
    setHistoryIndex(null);
    clearAttachedImages();
    setShowSectionPopup(false);
    setSectionQuery("");

    await submitAssistantRequest({
      requestContent: userInput,
      replyQuote: replyQuote?.excerpt,
      images,
      restoreInputOnError: userInput,
    });
  };

  /* ── Learning Agent submit path ─────────────────────────────────────────
   * Ordinary chat above is untouched. Everything below uses the frozen
   * envelope + adapter and never calls parseToolCalls/executeToolCalls. */

  const currentAgentSourceSignature = useCallback(
    () =>
      [
        context?.documentId ?? "",
        selectedSectionNodes.map((node) => node.id).join(","),
        (context?.selection ?? pinnedSelection?.excerpt ?? "").slice(0, 120),
        agentSourceDocs.map((document) => document.id).join(","),
      ].join("|"),
    [context?.documentId, context?.selection, pinnedSelection?.excerpt, selectedSectionNodes, agentSourceDocs]
  );

  /** Resolve current library records by frozen ids (never the global doc). */
  const collectAgentDocuments = useCallback((): LearningAgentDocumentInput[] => {
    const documents: LearningAgentDocumentInput[] = [];
    const seen = new Set<string>();
    const add = (documentId?: string) => {
      if (!documentId || documentId.startsWith("extract:") || seen.has(documentId)) return;
      const document = useDocumentStore
        .getState()
        .documents.find((candidate) => candidate.id === documentId);
      seen.add(documentId);
      if (!document) {
        // The currently attached reader document may not be hydrated into the
        // store yet; freeze its id/title rather than silently dropping it.
        if (documentId === context?.documentId) {
          documents.push({
            id: documentId,
            title: assistantDocumentTitle ?? "Attached document",
          });
        }
        return;
      }
      documents.push({
        id: document.id,
        title: document.title,
        contentVersion: document.contentHash,
        fileType: document.fileType,
        isLocalOnly: document.isLocalOnly,
        isAiExcluded: document.isAiExcluded,
      });
    };
    add(context?.documentId);
    for (const document of agentSourceDocs) add(document.id);
    return documents;
  }, [context?.documentId, assistantDocumentTitle, agentSourceDocs]);

  /** Add/remove an explicit source from the picker without closing it. */
  const handleToggleAgentSourceDocument = useCallback(
    (document: Document) => {
      const alreadyAttached = agentSourceDocs.some(
        (candidate) => candidate.id === document.id
      );
      if (alreadyAttached) {
        setAgentSourceDocs((prev) =>
          prev.filter((candidate) => candidate.id !== document.id)
        );
        // Revoke this source for existing frozen drafts too; approval stays
        // blocked until a new run revalidates it.
        setAgentRevokedSourceIds((prev) =>
          prev.includes(document.id) ? prev : [...prev, document.id]
        );
        return;
      }
      setAgentSourceDocs((prev) =>
        prev.some((candidate) => candidate.id === document.id)
          ? prev
          : [
              ...prev,
              {
                id: document.id,
                title: document.title,
                contentVersion: document.contentHash,
                fileType: document.fileType,
                isLocalOnly: document.isLocalOnly,
                isAiExcluded: document.isAiExcluded,
              },
            ]
      );
      setAgentRevokedSourceIds((prev) =>
        prev.filter((id) => id !== document.id)
      );
      // Picking multiple papers explicitly is a multi-paper scope.
      setAgentScope((current) =>
        current === "papers" ||
        agentSourceDocs.length >= 1 ||
        document.id !== context?.documentId
          ? "papers"
          : current
      );
    },
    [agentSourceDocs, context?.documentId]
  );

  const buildAgentSelection = useCallback((): SelectionSnapshot | undefined => {
    const excerpt = context?.selection?.trim() || pinnedSelection?.excerpt?.trim();
    if (!excerpt) return undefined;
    const documentId =
      context?.documentId && !context.documentId.startsWith("extract:")
        ? context.documentId
        : pinnedSelection?.documentId;
    const page = context?.position?.pageNumber;
    return {
      originalText: excerpt,
      documentId,
      title: pinnedSelection?.documentTitle ?? assistantDocumentTitle,
      locator: page && page > 0 ? { page } : undefined,
    };
  }, [context?.selection, context?.documentId, context?.position?.pageNumber, pinnedSelection, assistantDocumentTitle]);

  const agentSectionResolvingRef = useRef(false);
  const buildAgentSection = useCallback(async (sectionOverride?: SectionNode): Promise<LearningAgentSectionInput | undefined> => {
    const sections = sectionOverride ? [sectionOverride] : selectedSectionNodes;
    if (!sections.length) return undefined;
    const documentId = sections[0].documentId ?? context?.documentId;
    if (!documentId || context?.extractId) throw new Error("Select sections from one source document before running the agent.");
    const focused = await resolveScopedSectionContext({ selectedSections: sections, availableSections: assistantSectionFlat, documentId,
      maxTokens: Number.MAX_SAFE_INTEGER / 8, loadCanonicalText: () => loadDocumentQaText(documentId, { getDocument, extractDocumentText }),
      pdfPageSource: context?.getPdfPageSource?.(),
      rebuildAvailableSections: (text) => buildSectionsSnapshot(documentId, text, useDocumentOutlineStore.getState().getOutline(documentId)).flat });
    if (!focused.ok) throw new Error(`Could not load the selected sections: ${focused.unresolved.map(describeSectionDiagnostic).join("; ")}. Reselect them; no request was made.`);
    return { documentId, title: focused.labels.join("; "), text: focused.content, sectionId: focused.source.sectionIds.join(","), source: focused.source, bodies: focused.bodySegments };
  }, [selectedSectionNodes, context?.documentId, context?.extractId, context?.getPdfPageSource, assistantSectionFlat]);

  const appendAgentSystemMessage = useCallback(
    (conversationKeyAtStart: string, content: string) => {
      appendMessagesIfSameConversation(conversationKeyAtStart, (prev) => [
        ...prev,
        {
          id: `agent-system-${Date.now()}`,
          role: "system",
          content,
          timestamp: Date.now(),
        },
      ]);
    },
    []
  );

  const stopLearningAgent = useCallback(() => {
    agentAbortRef.current?.abort();
    setAgentNotice(t("assistant.agent.stopped"));
  }, [t]);

  const submitLearningAgentRequest = useCallback(
    async (request: {
      intent: string;
      documents: LearningAgentDocumentInput[];
      selection?: SelectionSnapshot;
      section?: LearningAgentSectionInput;
      scope?: LearningAgentScopeKind;
      forceKind?: "ondevice" | "cloud";
      explicitRetry?: boolean;
      userInput?: string;
    }) => {
      if (isLoading) return;
      if (isSubscriptionProvider(effectiveProvider)) {
        setAgentNotice(subscriptionAgentUnavailable);
        return;
      }
      const conversationKeyAtStart = `${activeConversationKeyRef.current}:${requestEpochRef.current}`;
      const ownerRevision = requestEpochRef.current;
      const userText = request.userInput ?? request.intent;

      appendMessagesIfSameConversation(conversationKeyAtStart, (prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          role: "user",
          content: userText,
          timestamp: Date.now(),
        },
      ]);
      setIsLoading(true);
      setAgentNotice(null);
      setAgentCloudRetry(null);
      setAgentRevokedSourceIds([]);

      const scope = inferLearningAgentScope(request.intent, {
        explicit: request.scope,
        documentCount: request.documents.length,
        hasSection: Boolean(request.section),
        hasSelection: Boolean(request.selection),
      });
      // Explicit route selection (change §2): the Assistant hands its picker
      // choice + the matching store config to the Learning Agent so every
      // generation request is served by exactly that provider/model.
      const providerRows = useLLMProvidersStore.getState().providers;
      const configRow =
        request.forceKind !== "ondevice"
          ? (effectiveProviderId ? providerRows.find((p) => p.id === effectiveProviderId) : undefined) ??
            providerRows.find((p) => p.provider === effectiveProvider && p.enabled) ??
            providerRows.find((p) => p.provider === effectiveProvider)
          : undefined;
      const selection: LearningAgentRouteSelection | undefined = configRow
        ? { providerId: effectiveProvider, config: { ...configRow }, kind: "cloud" }
        : undefined;
      const prepared = resolveLearningAgentScope({
        conversationId: activeConversationKeyRef.current,
        ownerRevision,
        intent: request.intent,
        scope,
        documents: request.documents,
        primaryDocumentId: request.documents[0]?.id,
        selection: request.selection,
        section: request.section,
      });
      if (prepared.ok === false) {
        appendAgentSystemMessage(
          conversationKeyAtStart,
          prepared.reason === "needs-section"
            ? t("assistant.agent.needSection")
            : prepared.message
        );
        setInput(userText);
        setIsLoading(false);
        return;
      }

      const preflight = await preflightLearningAgent({
        documents: request.documents,
        forceKind: request.forceKind,
        explicitDestinationRetry: request.explicitRetry,
        selection,
      });
      if (
        conversationKeyAtStart !==
        `${activeConversationKeyRef.current}:${requestEpochRef.current}`
      ) {
        return;
      }
      if (!preflight.ok || !preflight.provider) {
        appendAgentSystemMessage(
          conversationKeyAtStart,
          `${t("assistant.agent.preflightBlocked", {
            reason: preflight.blockers.map((blocker) => blocker.message).join(" "),
          })}${
            preflight.embedding?.limitation
              ? ` ${t("assistant.agent.embeddingDegraded", {
                  reason: preflight.embedding.limitation,
                })}`
              : ""
          }`
        );
        setInput(userText);
        setIsLoading(false);
        return;
      }

      const run = bindLearningAgentPlan(prepared.run, preflight);
      const controller = new AbortController();
      agentAbortRef.current?.abort();
      agentAbortRef.current = controller;
      agentRunTokenRef.current = run.runId;
      agentFrozenSignatureRef.current = currentAgentSourceSignature();
      setAgentProgress({ runId: run.runId, turn: 0, proposals: 0 });

      const isCurrentRun = () =>
        agentRunTokenRef.current === run.runId &&
        conversationKeyAtStart ===
          `${activeConversationKeyRef.current}:${requestEpochRef.current}`;

      try {
        const outcome = await runLearningAgent(run, {
          provider: preflight.provider,
          signal: controller.signal,
          capabilityRevision: preflight.capabilityRevision,
          selection,
          onEvent: (event) => {
            if (!isCurrentRun()) return;
            if (event.type === "turn-start") {
              setAgentProgress((prev) =>
                prev ? { ...prev, turn: event.turn } : prev
              );
            } else if (event.type === "proposal-added") {
              setAgentProgress((prev) =>
                prev ? { ...prev, proposals: event.total } : prev
              );
            } else if (event.type === "tool-result") {
              setAgentProgress((prev) =>
                prev ? { ...prev, lastTool: event.displayDigest } : prev
              );
            }
          },
        });

        // Late results after Stop/conversation switch/source change never
        // render and never persist.
        if (!isCurrentRun()) return;

        const result = outcome.result;
        const proposals = result.proposals;
        const view: LearningAgentRunView = {
          runId: run.runId,
          conversationId: run.conversationId,
          intent: run.intent,
          scope: run.scope,
          sources: run.sources,
          selection: run.selection,
          sectionTitle: run.section?.title,
          proposals,
          provider: run.generation.providerId,
          model: selection?.config.model,
          servedModel: result.servedModel,
          servedProviderId: result.providerId,
          selectedProviderId: selection?.providerId,
          modelClass: "full",
          capabilityRevision: preflight.capabilityRevision,
          endReason: result.endReason,
          explanation: result.explanation,
          partial: result.endReason !== "final-answer",
          restored: false,
        };
        const answer =
          result.answer.trim() ||
          result.explanation ||
          t("assistant.agent.noAnswer");
        const assistantMessage: Message = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: answer,
          timestamp: Date.now(),
          agentRun: proposals.length > 0 ? view : undefined,
        };
        appendMessagesIfSameConversation(conversationKeyAtStart, (prev) => [
          ...prev,
          assistantMessage,
        ]);

        if (proposals.length > 0) {
          setAgentDraft(
            buildAgentDraftArtifact({
              runId: run.runId,
              conversationId: run.conversationId,
              intent: run.intent,
              scope: run.scope,
              sources: run.sources,
              selection: run.selection,
              sectionTitle: run.section?.title,
              proposals,
              partial: result.endReason !== "final-answer",
              endReason: result.endReason,
              explanation: result.explanation,
            })
          );
        }

        if (result.endReason === "cancelled" || result.endReason === "blocked") {
          setAgentNotice(result.explanation ?? t("assistant.agent.stopped"));
        }
        if (
          result.endReason === "error" &&
          run.generation.kind === "ondevice" &&
          hasCloudProvider()
        ) {
          setAgentCloudRetry({
            intent: run.intent,
            documents: request.documents,
            selection: request.selection,
            section: request.section,
          });
          setAgentNotice(t("assistant.agent.retryCloudHint"));
        }
      } catch (error) {
        if (!isCurrentRun()) return;
        appendAgentSystemMessage(
          conversationKeyAtStart,
          `${t("assistant.agent.error")} ${
            error instanceof Error ? error.message : String(error)
          }`
        );
      } finally {
        if (isCurrentRun()) {
          setIsLoading(false);
          setAgentProgress(null);
          agentAbortRef.current = null;
          agentRunTokenRef.current = null;
          agentFrozenSignatureRef.current = null;
        }
      }
    },
    [
      agentSourceDocs,
      appendAgentSystemMessage,
      appendMessagesIfSameConversation,
      assistantDocumentTitle,
      currentAgentSourceSignature,
      isLoading,
      t,
    ]
  );

  const handleSendAgentMessage = useCallback(async (sectionOverride?: SectionNode) => {
    const userInput = input.trim();
    if (!userInput || isLoading) return;
    const documents = collectAgentDocuments();
    const selection = buildAgentSelection();
    if (agentSectionResolvingRef.current) return;
    agentSectionResolvingRef.current = true;
    const owner = `${activeConversationKeyRef.current}:${requestEpochRef.current}`;
    let section: LearningAgentSectionInput | undefined;
    try { section = await buildAgentSection(sectionOverride); }
    catch (error) { setAgentNotice(error instanceof Error ? error.message : "Reselect the source sections."); return; }
    finally { agentSectionResolvingRef.current = false; }
    if (owner !== `${activeConversationKeyRef.current}:${requestEpochRef.current}`) return;
    if (!section && !selection && /\b(this|current) (section|chapter)\b/i.test(userInput)) {
      setShowSectionPopup(true); setAgentNotice(t("assistant.agent.needSection")); return;
    }
    if (agentSourceDocs.length > 0 && documents.length < agentSourceDocs.length) {
      setAgentNotice(
        t("assistant.agent.partialSources", {
          missing: agentSourceDocs.length - documents.length,
        })
      );
    }
      setInput("");
    historyDraftRef.current = "";
    setHistoryIndex(null);
    setShowSectionPopup(false);
    setSectionQuery("");
    await submitLearningAgentRequest({
      intent: userInput,
      documents,
      selection,
      section,
      scope: agentScope,
      userInput,
    });
  }, [
    agentScope,
    agentSourceDocs.length,
    buildAgentSection,
    buildAgentSelection,
    collectAgentDocuments,
    input,
    isLoading,
    submitLearningAgentRequest,
    t,
  ]);

  const retryLearningAgentOnCloud = useCallback(async () => {
    const retry = agentCloudRetry;
    if (!retry || isLoading) return;
    setAgentCloudRetry(null);
    await submitLearningAgentRequest({
      intent: retry.intent,
      documents: retry.documents,
      selection: retry.selection,
      section: retry.section,
      forceKind: "cloud",
      explicitRetry: true,
      userInput: retry.intent,
    });
  }, [agentCloudRetry, isLoading, submitLearningAgentRequest]);

  // Explicit mode handoff from the command palette: select the mode, never
  // send a request.
  useEffect(() => {
    const apply = () => {
      const request = consumeLearningAgentMode();
      if (!request) return;
      setIsSourceMenuOpen(false);
      setIsComposerMenuOpen(false);
      setComposerMode("agent");
      setTimeout(() => textareaRef.current?.focus(), 0);
    };
    apply();
    return subscribeLearningAgentMode(() => apply());
  }, []);

  // Feature flag off stops the run (no further generation/tool work).
  useEffect(() => {
    if (aiAgentFeatureEnabled) return;
    agentAbortRef.current?.abort();
    agentAbortRef.current = null;
    agentRunTokenRef.current = null;
    setAgentProgress(null);
    setComposerMode("chat");
  }, [aiAgentFeatureEnabled]);

  // Source changes (attachment/selection/section/document) stop the run; the
  // frozen envelope can never silently follow the new source.
  useEffect(() => {
    if (!agentAbortRef.current) return;
    const signature = currentAgentSourceSignature();
    if (
      agentFrozenSignatureRef.current &&
      signature !== agentFrozenSignatureRef.current
    ) {
      agentAbortRef.current.abort();
      setAgentNotice(
        "Stopped: the attached source or selection changed. Start a new run with the new scope."
      );
    }
  }, [currentAgentSourceSignature]);

  // Unmount/teardown stops the run and invalidates its result token.
  useEffect(
    () => () => {
      agentRunTokenRef.current = null;
      agentAbortRef.current?.abort();
    },
    []
  );

  const handleCreateFlashcardsFromMessage = (sourceMessage: Message) => {
    const ineligibility = getFlashcardIneligibilityReason(sourceMessage);
    if (ineligibility) {
      toast.info(
        t(ASSISTANT_MESSAGE_FLASHCARD_DISPLAY_KEY),
        t(ASSISTANT_MESSAGE_FLASHCARD_UNAVAILABLE_KEY),
      );
      return;
    }
    if (isLoading || flashcardGeneratingMessageId === sourceMessage.id) return;

    const { requestContent, sourceContent } = buildAssistantMessageFlashcardRequest(getAssistantAnswer(sourceMessage.content));
    void submitAssistantRequest({
      requestContent,
      displayContent: t(ASSISTANT_MESSAGE_FLASHCARD_DISPLAY_KEY),
      conversationHistoryOverride: [],
      sourceContentOverride: sourceContent,
      capturedDocumentContext: captureDocumentContext(context?.documentId, assistantDocumentTitle),
      skipMemoryExtraction: true,
      skipLocalCommands: true,
      originatingMessageId: sourceMessage.id,
    });
  };

  const callLLM = async (
    prompt: string,
    contextData: Record<string, unknown> & {
      replyQuote?: string;
      signal?: AbortSignal;
      onProgress?: (stage: "sources" | "model" | "tools" | "validation") => void;
      onPreview?: (text: string) => void;
    },
    isTwentyRules?: boolean,
    throwOnLlmError?: boolean,
  ): Promise<{ content: string; toolCalls?: ToolCall[]; imagesStripped?: boolean; modelName?: string; sourceContext?: SectionSourceReference; pdfPageCitations?: Citation[]; diagnostics?: StructuredTurnDiagnostics; sourceCoverage?: "full" | "window" | "chunks" | "hierarchical-full" | "none" }> => {
    const mentionCandidates = selectionSection
      ? [selectionSection, ...assistantSectionFlat]
      : assistantSectionFlat;
    const action = contextData.action as ActionEnvelope | undefined;
    const turnScope = action?.scope ?? scope;
    const turnTools = action ? getAvailableTools().filter(tool => action.actionId === 'flashcards' && CARD_ACTION_TOOLS.has(tool.name)) : getAvailableTools();
    const mentionResolution = resolvePromptSectionMentions(action ? '' : prompt, action ? [] : selectedSectionNodes, action ? [] : mentionCandidates);
    const hasSectionMentions = mentionResolution.tokens.length > 0;
    if (mentionResolution.ambiguous.length > 0) {
      const detail = mentionResolution.ambiguousTitles.find(
        (entry) => entry.token === mentionResolution.ambiguous[0],
      );
      const names = detail?.titles.length ? ` (${detail.titles.join(", ")})` : "";
      throw new Error(
        `The section chip “${mentionResolution.ambiguous[0]}” matches more than one section${names}. Choose the intended section again; no request was made.`,
      );
    }
    if (mentionResolution.unresolved.length > 0) {
      throw new Error(
        `The section chip “${mentionResolution.unresolved[0]}” is no longer available. Choose it again; no request was made.`,
      );
    }
    const promptSectionNodes = mentionResolution.nodes;

    try {
      const privacyDocuments = (isMobileSession || action) ? await authorizeAssistantHistory({
        sources: [action ? contextData.turnProvenance : assistantSourceProvenance(contextData.currentContext as AssistantContext), ...(contextData.conversationHistory as Message[]).map(m => m.provenance)],
        providerId: effectiveProvider, strictLocalOnly: useSettingsStore.getState().settings.ai.strictLocalOnly, getDocument,
      }) : undefined;
      const toolInstruction = buildToolInstruction(turnTools, isTwentyRules);
      const effectivePrompt = isTwentyRules
        ? (stripTwentyRulesCommand(prompt) || "Create atomic flashcards from the provided content strictly following the 20 Rules of Knowledge Formulation.")
        : prompt;
      const currentUserImages = contextData.currentUserImages as AttachedImage[] | undefined;
      let resolvedUserPrompt = effectivePrompt;

      const llmContext = contextData.currentContext as AssistantContext;
      const contextWindow = contextWindowTokens && contextWindowTokens > 0 ? contextWindowTokens : 2000;
      const isOllama = effectiveProvider === "ollama";
      const providerSnapshot = (contextData.providerSnapshot as ReturnType<typeof useLLMProvidersStore.getState>["providers"] | undefined) ?? useLLMProvidersStore.getState().providers;
      const providerConfig = effectiveProviderId ? providerSnapshot.find(p => p.id === effectiveProviderId)
        : providerSnapshot.find(p => p.provider === effectiveProvider && p.enabled) ?? providerSnapshot.find(p => p.provider === effectiveProvider);
      const policy = resolveRequestPolicy({
        provider: effectiveProvider,
        providerMaxOutput: providerConfig?.maxTokens,
        maxOutputOverride: providerConfig?.maxTokens,
        perModelOverride: providerConfig?.model
          ? providerConfig.modelContextWindows?.[providerConfig.model]
          : undefined,
        providerContextTokens: providerConfig?.contextWindowTokens,
        globalContextTokens: useSettingsStore.getState().settings.ai.maxTokens,
        autoPreset: providerConfig?.contextWindowPreset === "auto",
        applyOllamaDefaultGuard: isOllama,
      });
      const promptBudget = policy.promptBudgetTokens;
      const scopedTokens = (promptSectionNodes.length || pinnedSelection?.excerpt) ? scopedBodyTokenBudget({ promptBudgetTokens: promptBudget, instructions: toolInstruction + (providerConfig?.systemPrompt ?? ""), userPrompt: effectivePrompt, history: contextData.conversationHistory as Message[] }) : promptBudget;
      const frontendTrimRatio = isOllama ? 1 : 0.7;
      const effectiveContextWindow = isOllama
        ? promptBudget
        : (llmContext?.contextWindowTokens && llmContext.contextWindowTokens > 0
          ? llmContext.contextWindowTokens
          : contextWindow);
      const sourceContentOverride = typeof contextData.sourceContentOverride === "string"
        ? contextData.sourceContentOverride.trim()
        : "";
      const pdfSectionSource = promptSectionNodes.length > 0 ? llmContext?.getPdfPageSource?.() : undefined;
      const usesPdfSections = pdfSectionSource && !parsePdfPageRequest(prompt);

      const resolvedContext: ResolvedAssistantContext = sourceContentOverride || usesPdfSections
        ? {
            status: "ready" as const,
            content: sourceContentOverride,
            source: "document" as const,
            coverage: undefined,
            pageScoped: false,
          }
        : llmContext?.resolveForPrompt
          ? await llmContext.resolveForPrompt(prompt, {
              documentId: llmContext.documentId,
              signal: contextData.signal,
              usesLibraryScope: turnScope === "library",
              sourceTokenBudget: pdfSourceTokenBudget(promptBudget, effectivePrompt, contextData.conversationHistory as Message[], toolInstruction + (providerConfig?.systemPrompt ?? "")),
            })
          : {
              status: llmContext?.status ?? "ready",
              coverage: undefined,
              pageScoped: false,
              content: typeof llmContext?.content === "string" ? llmContext.content : undefined,
              source: (llmContext?.source as any) ?? "document",
              message: llmContext?.statusMessage,
            };
      if (resolvedContext.pdfPagesRequested && (resolvedContext.status !== "ready" || promptSectionNodes.length > 0)) {
        return { content: resolvedContext.message ?? "Send a PDF page range and attached sections as separate requests so each answer uses the intended source." };
      }

      const selectionNodes = promptSectionNodes.filter(
        (n) => n.source === "selection" || n.source === "media-transcript",
      );
      const sectionNodes = promptSectionNodes.filter(
        (n) => n.source !== "selection" && n.source !== "media-transcript",
      );

      let finalResolvedContent = "";
      let sourceContext: SectionSourceReference | undefined;
      let selectionContext = "";
      let selectionTruncated = false;
      let contextContent = "";
      let usedDocumentFallback = false;
      /** How much of the active document the supplied content covers. */
      let sourceCoverageForRequest: "full" | "window" | "chunks" | undefined;

      if (sourceContentOverride) {
        finalResolvedContent = sourceContentOverride;
        contextContent = sourceContentOverride;
        sourceCoverageForRequest = action?.target.coverage ?? "full";
        sourceContext = action?.target.sourceContext;
        resolvedUserPrompt = effectivePrompt;
      } else {
      finalResolvedContent = resolvedContext.content ?? "";
      if (promptSectionNodes.length > 0 && llmContext?.type === "document") {
        const documentId = llmContext.documentId;
        const attachedKey = llmContext.contextKey ?? documentId ?? "attached-content";
        const realDocumentId = documentId && !llmContext.extractId && !documentId.startsWith("extract:") ? documentId : undefined;
        const available = [ ...(selectionSection ? [selectionSection] : []), ...assistantSectionFlat ];
        const focused = await resolveScopedSectionContext({ selectedSections: promptSectionNodes, availableSections: available,
          documentId: documentId ?? attachedKey,
          maxTokens: usesPdfSections ? pdfSourceTokenBudget(promptBudget, effectivePrompt, contextData.conversationHistory as Message[], toolInstruction + (providerConfig?.systemPrompt ?? "")) : Math.min(effectiveContextWindow, scopedTokens),
          currentText: llmContext.content, pdfPageSource: pdfSectionSource, signal: contextData.signal,
          loadCanonicalText: () => realDocumentId ? loadDocumentQaText(realDocumentId, { getDocument, extractDocumentText }) : Promise.resolve(llmContext.content ?? ""),
          rebuildAvailableSections: (text) => [ ...(selectionSection ? [selectionSection] : []), ...buildSectionsSnapshot(documentId ?? attachedKey, text, realDocumentId ? useDocumentOutlineStore.getState().getOutline(realDocumentId) : undefined).flat ] });
        if (!focused.ok) throw new Error(`Could not focus the selected sections: ${focused.unresolved.map(describeSectionDiagnostic).join("; ")}. Reselect them before sending; no request was made.`);
        finalResolvedContent = focused.content;
        sourceContext = focused.source;
        sourceCoverageForRequest = focused.truncated ? "window" : "chunks";
        selectionTruncated = focused.truncated;
        if (selectionNodes.length) selectionContext = focused.content;
        const request = createDocumentQaRequestContent({ documentContext: focused.content, userQuestion: prompt.replace(/#{([^}]+)}/g, "").trim(), focusLabel: focused.labels.join(", ") });
        resolvedUserPrompt = request.userPromptContent;
      }
      }

      if (selectionTruncated) {
        toast.info(t("assistant.selectionTruncated"), t("assistant.selectionTruncatedDesc"));
      }

      contextContent = typeof finalResolvedContent === "string"
        ? finalResolvedContent.trim()
        : typeof resolvedContext.content === "string"
          ? resolvedContext.content.trim()
          : "";

      if ((!contextContent || resolvedContext.status !== "ready")
          && llmContext?.type === "document" && llmContext.documentId
          && !resolvedContext.pageScoped
          && promptSectionNodes.length === 0) {
        const fallbackText = (await loadDocumentQaText(
          llmContext.documentId,
          { getDocument, extractDocumentText },
        )).trim();
        if (fallbackText) {
          finalResolvedContent = fallbackText;
          contextContent = fallbackText;
          usedDocumentFallback = true;
        }
      }

      const hasExplicitSelectionContext = selectionNodes.length > 0 && selectionContext.trim().length > 0;
      // Pinned Ask snapshot (selection-aware-assistant): when the live
      // highlight is gone the resolver no longer contains the selection, so
      // re-inject the pinned excerpt first to keep follow-ups grounded.
      const pinnedApplies = Boolean(
        pinnedSelection?.excerpt && !contextData.replyQuote && !sourceContentOverride && !action && promptSectionNodes.length === 0 &&
        !resolvedContext.pdfPagesRequested &&
        !hasExplicitSelectionContext &&
        llmContext?.type === "document" &&
        (!pinnedSelection.documentId || !llmContext?.documentId || pinnedSelection.documentId === llmContext.documentId) &&
        !finalResolvedContent.includes("Selected text:"),
      );
      if (pinnedApplies && pinnedSelection) {
        const sourceLabel = pinnedSelection.documentTitle
          ? `${pinnedSelection.documentTitle}${pinnedSelection.locator ? ` • ${pinnedSelection.locator}` : ""}`
          : (pinnedSelection.locator ?? llmContext?.documentId ?? "selection");
        const passage = buildSelectionFocusedContext([createSelectionSection(pinnedSelection.excerpt, sourceLabel)], { maxTokens: Math.min(effectiveContextWindow, scopedTokens) });
        finalResolvedContent = `${SELECTION_PRECEDENCE_INSTRUCTION}\n\n${passage.content}`;
        contextContent = finalResolvedContent.trim();
      }
      if (resolvedContext.pageScoped && resolvedContext.status !== "ready" && !contextContent) {
        return { content: resolvedContext.message ?? "Text from the current PDF page is unavailable." };
      }
      // Explicit expansion (assistant-external-lookup): doc-first answer, then
      // broader background. Brave runs only on explicit trigger; failures and
      // missing keys degrade to knowledge-only with a disclosure note.
      const wantsExpansion = !resolvedContext.pdfPagesRequested && shouldExpandBeyondDocument(prompt, false, scope);
      if (wantsExpansion && !sourceContentOverride && llmContext?.type === "document") {
        const expansionInstruction = buildDocFirstExpansionInstruction();
        if (!resolvedUserPrompt.includes("Answer from the selection")) {
          resolvedUserPrompt = `${expansionInstruction}\n\n${resolvedUserPrompt}`;
        }
        if (shouldTriggerWebLookup(prompt, false, scope)) try {
          const lookupQuery = buildWebSearchQuery(prompt, pinnedSelection?.excerpt || llmContext?.selection);
          const { results } = await fetchBraveSearchWithTimeout(
            lookupQuery,
            (command, args) => invokeCommand(command, args),
          );
          const webContext = formatBraveContext(results);
          if (webContext) {
            finalResolvedContent = `${finalResolvedContent}${webContext}`;
            contextContent = finalResolvedContent.trim();
          } else {
            finalResolvedContent = `${finalResolvedContent}\n\n_${buildNoLiveLookupNote()}_`;
            contextContent = finalResolvedContent.trim();
          }
        } catch {
          finalResolvedContent = `${finalResolvedContent}\n\n_${buildNoLiveLookupNote()}_`;
          contextContent = finalResolvedContent.trim();
        }
      }
      if (scope === "document" && (((!usedDocumentFallback && resolvedContext.status !== "ready") && !hasExplicitSelectionContext && !pinnedApplies) || !contextContent)) {
        // Hand the empty evidence to the orchestrator, which returns the
        // honest missing-evidence response with a Switch to Chat action.
        contextContent = "";
      }

      // Document scope: whole-document requests (summarize/overview/"what is
      // this about") are served from the largest affordable evidence. The
      // resolved context may be a bounded window around the reader position;
      // when the canonical full text fits the prompt budget it is strictly
      // better grounding for the whole document. Oversized documents keep the
      // window and are marked partial so the answer cannot claim exhaustiveness.
      if (scope === "document") {
        sourceCoverageForRequest ??= resolvedContext.coverage;
        if (
          isWholeDocumentRequest(effectivePrompt) &&
          !resolvedContext.pageScoped &&
          !llmContext?.extractId &&
          !sourceContentOverride &&
          !hasExplicitSelectionContext &&
          sectionNodes.length === 0
        ) {
          const realDocumentId =
            llmContext?.documentId && !llmContext.documentId.startsWith("extract:")
              ? llmContext.documentId
              : null;
          if (realDocumentId) {
            try {
              const fullText = (await loadDocumentQaText(realDocumentId, { getDocument, extractDocumentText })).trim();
              if (fullText) {
                const fullTokens = await countTokens(fullText);
                if (fullTokens <= effectiveContextWindow) {
                  finalResolvedContent = fullText;
                  contextContent = fullText;
                  sourceCoverageForRequest = "full";
                } else if (!sourceCoverageForRequest) {
                  sourceCoverageForRequest = "window";
                }
              }
            } catch {
              // Full-text loading failed: keep the resolved window and its
              // coverage marker; the answer stays honestly partial.
            }
          }
        }
      }

      if (isAppleFmAssistantProvider(effectiveProvider)) {
        if (!assistantUseAppleFoundation || !appleFmAvailable) {
          return {
            content: "Apple Intelligence is not available. Enable it in Settings → AI → On-device AI.",
          };
        }

        let imagesStripped = false;
        if (currentUserImages && currentUserImages.length > 0) {
          imagesStripped = true;
        }

        const appleFmUserPrompt = sectionNodes.length > 0
          ? (prompt.replace(/#{([^}]+)}/g, "").trim() || effectivePrompt)
          : effectivePrompt;
        const fmResponse = await runAssistantTurn({
          action,
          signal: contextData.signal as AbortSignal,
          onProgress: contextData.onProgress,
          onPreview: contextData.onPreview,
          scope: turnScope, userQuestion: appleFmUserPrompt, replyQuote: contextData.replyQuote, sourceType: llmContext?.type,
          sourceId: toolExecutionContextRef.current.sourceEnvelope?.documentId ?? llmContext?.documentId, sourceEnvelope: toolExecutionContextRef.current.sourceEnvelope, sourceTitle: action?.target.title ?? llmContext?.metadata?.title ?? assistantDocumentTitle,
          sourceContent: contextContent, sourceCoverage: sourceCoverageForRequest,
          pdfPageEvidence: resolvedContext.pdfPageEvidence,
          explicitSourceContent: Boolean(resolvedContext.pageScoped || sourceContentOverride || pinnedApplies || promptSectionNodes.length || toolExecutionContextRef.current.sourceEnvelope?.kind === "extract"),
          playbackTimeSeconds: llmContext?.position?.currentTime,
          history: (contextData.conversationHistory as Message[]).map((m) => ({ ...m, images: m.images?.map((image) => image.dataUrl) })), tools: turnTools,
          hasAttachments: !!currentUserImages?.length,
          provider: "apple-foundation", isTwentyRules, twentyRulesPrompt: buildTwentyRulesSystemPrompt(),
          documentsForPrivacyCheck: privacyDocuments ?? (llmContext?.documentId ? [await getDocument(llmContext.documentId)] : []),
          strictLocalOnly: useSettingsStore.getState().settings.ai.strictLocalOnly,
          chatExecutor: async ({ messages, context: source, signal, onChunk }) => runAssistantAppleFmChat({
            systemInstruction: String(messages[0].content),
            conversationHistory: messages.slice(1, -1).map((m) => ({ role: m.role, content: String(m.content) })),
            userPrompt: String(messages.at(-1)?.content ?? appleFmUserPrompt), documentContext: source.content,
            maxOutputTokens: contextWindowTokens,
            signal,
            onChunk,
          }),
        });
        setSuggestSwitchToChat(Boolean(fmResponse.suggestSwitchToChat));

        return {
          content: fmResponse.rawContent,
          imagesStripped,
          modelName: appleFmProviderLabel,
          sourceContext,
          pdfPageCitations: fmResponse.pdfPageCitations,
          diagnostics: fmResponse.turnDiagnostics ?? fmResponse.diagnostics?.turnDiagnostics,
          sourceCoverage: fmResponse.sourceCoverage,
        };
      }

      const allProviders = providerSnapshot;
      const enabledProviders = providerSnapshot.filter(p => p.enabled);

      const selectedTypeProvider = effectiveProviderId ? allProviders.find(p => p.id === effectiveProviderId)
        : allProviders.find(p => p.provider === effectiveProvider && p.enabled) ?? allProviders.find(p => p.provider === effectiveProvider);

      if (!selectedTypeProvider) {
        const availableTypes = enabledProviders.map((p) => p.provider).join(", ");
        return {
          content: `No ${effectiveProvider} provider configured. Available providers: ${availableTypes || "None"}. Please add an API key in Settings.`,
        };
      }

      if (!selectedTypeProvider.enabled) {
        return {
          content: `The ${effectiveProvider} provider is configured but disabled. Please enable it in Settings, or select a different provider.`,
        };
      }

      if (providerRequiresApiKey(selectedTypeProvider.provider, selectedTypeProvider.baseUrl) && (!selectedTypeProvider.apiKey || !selectedTypeProvider.apiKey.trim())) {
        return {
          content: `${effectiveProvider} provider found but API key is empty. Please remove and re-add the provider in Settings.`,
        };
      }

      const provider = selectedTypeProvider;

      const modelName = (provider.model || effectiveProvider) as string;
      const imagesStripped = Boolean(currentUserImages?.length && !supportsVision(effectiveProvider, modelName));
      const response = await runAssistantTurn({
        action,
        signal: contextData.signal as AbortSignal,
        onProgress: contextData.onProgress,
        onPreview: contextData.onPreview,
        subscriptionDiagramQuestion: !action && !currentUserImages?.length && !hasSectionMentions &&
          (!llmContext || llmContext.type === "general") && resolvedUserPrompt === prompt &&
          contextData.subscriptionDiagramQuestion === prompt ? prompt : undefined,
        scope: turnScope, userQuestion: resolvedUserPrompt, replyQuote: contextData.replyQuote, history: (contextData.conversationHistory as Message[]).map((m) => ({
          ...m, content: m.role === "assistant" ? getAssistantAnswer(m.content) : m.content,
          images: m.images?.map((image) => image.dataUrl),
        })),
        sourceType: llmContext?.type ?? "general", sourceId: toolExecutionContextRef.current.sourceEnvelope?.documentId ?? llmContext?.documentId, sourceEnvelope: toolExecutionContextRef.current.sourceEnvelope,
        sourceTitle: action?.target.title ?? llmContext?.metadata?.title ?? assistantDocumentTitle, sourceUrl: llmContext?.url,
        sourceContent: contextContent, selectionExcerpt: action || contextData.replyQuote ? undefined : pinnedSelection?.excerpt ?? llmContext?.selection,
        sourceCoverage: sourceCoverageForRequest,
        pdfPageEvidence: resolvedContext.pdfPageEvidence,
        explicitSourceContent: Boolean(
          resolvedContext.pageScoped ||
            (sourceContentOverride && (!action || action.target.kind !== "document")) ||
            pinnedApplies ||
            promptSectionNodes.length ||
            toolExecutionContextRef.current.sourceEnvelope?.kind === "extract"
        ),
        completeTranscriptSource: Boolean(llmContext?.type === "video" && (turnScope === "document" || Boolean(action))),
        playbackTimeSeconds: llmContext?.position?.currentTime, transcriptStatus: llmContext?.transcriptStatus,
        documentsForPrivacyCheck: privacyDocuments ?? (llmContext?.documentId && !llmContext.documentId.startsWith("extract:") ? [await getDocument(llmContext.documentId)] : []),
        strictLocalOnly: useSettingsStore.getState().settings.ai.strictLocalOnly,
        provider: effectiveProvider, model: provider.model, apiKey: provider.apiKey,
        baseUrl: provider.baseUrl?.trim() || undefined, temperature: provider.temperature,
        maxOutputTokens: provider.maxTokens, configuredContextTokens: policy.configuredContextTokens,
        globalContextTokens: useSettingsStore.getState().settings.ai.maxTokens,
        memoryEnabled: useSettingsStore.getState().settings.ai.memoryEnabled,
        tools: turnTools, isTwentyRules, twentyRulesPrompt: buildTwentyRulesSystemPrompt(),
        systemInstruction: [provider.systemPrompt, toolInstruction].filter(Boolean).join("\n\n"),
        hasAttachments: !!currentUserImages?.length,
        userImages: imagesStripped ? undefined : currentUserImages?.map((image) => image.dataUrl),
        libraryExecutor: async ({ query, rewrittenQuery, history, contextPassage, replyQuote, contextBudgetTokens, k, signal, onProgress, onAnswerPreview }) => {
          const [{ askLibrary }, { resolveEmbeddingConfigForRag }, guards] = await Promise.all([
            import("../../lib/ai/tasks/definitions/libraryTask"), import("./ragConfig"),
            import("../../lib/ai/assistant/retrievalGuards"),
          ]);
          const config = await resolveEmbeddingConfigForRag();
          // Defect A2 fix: the sidebar must pass the same frozen restriction
          // the plan shows. A strict Document scope without ids refuses
          // retrieval rather than searching the whole library.
          const frozen =
            guards.frozenSetForScope(scope, {
              documentId: llmContext?.documentId,
              selectionDocumentId: pinnedSelection?.documentId,
            }) ?? (scope === "library" ? { kind: "library" as const } : null);
          if (!frozen) {
            throw new guards.RetrievalDeniedError(
              "Document scope has no resolvable document id; refusing to widen to the library",
              "scope_requires_restriction",
            );
          }
          const filters = guards.resolveRetrievalFilters(scope, frozen);
          return askLibrary({
            query: replyQuote ? query : rewrittenQuery,
            provider: new PinnedCloudProvider(provider),
            history,
            contextPassage,
            replyQuote,
            contextBudgetTokens,
            k,
            config,
            filters,
            evidenceScope: scope === "library" ? "library" : "document",
            signal,
            onProgress,
            onAnswerPreview,
          });
        },
      });
      setSuggestSwitchToChat(Boolean(response.suggestSwitchToChat));

      return {
        content: response.rawContent,
        imagesStripped,
        modelName,
        sourceContext,
        pdfPageCitations: response.pdfPageCitations,
        diagnostics: response.turnDiagnostics ?? response.diagnostics?.turnDiagnostics,
        sourceCoverage: response.sourceCoverage,
      };
    } catch (error) {
      if (contextData.signal?.aborted || (error instanceof Error && error.name === "AbortError")) throw error;
      if (libraryGenerationFailureMessage(error)) throw error;
      console.error("LLM API error:", error);
      if (hasSectionMentions || throwOnLlmError) throw error;
      // Better error handling - Tauri errors can be strings or objects
      const errorMessage = error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : JSON.stringify(error);
      return {
        content: `Error calling LLM: ${errorMessage}`,
      };
    }
  };

  const getAvailableTools = () => {
    return availableTools;
  };

  const executeToolCalls = async (
    messageId: string,
    calls: ToolCall[],
    sectionSourceContext?: SectionSourceReference,
    stillCurrent: () => boolean = () => true,
  ) => {
    const capturedToolContext = { ...toolExecutionContextRef.current };
    const results: ToolExecutionResult[] = [];
    // Track deck names created in this batch so we can tag subsequent cards with matching tags
    const batchDeckNames: string[] = [];
    const createsCards = calls.some((call) => CARD_CREATION_TOOL_NAMES.has(call.name));
    // Capture-time provenance: when the request focused a `#` section, resolve
    // its locator once so every created card can navigate back to it. The
    // section ranges were computed against the canonical document text.
    const sourceArgs = sectionSourceContext?.documentId
      ? await (async () => {
          try {
            const doc = await getDocument(sectionSourceContext.documentId!);
            const reference = buildSourceReferenceFromSection(
              sectionSourceContext,
              [doc?.content],
              doc?.fileType,
            );
            return reference ? referenceToToolSourceArg(reference) : undefined;
          } catch {
            return undefined;
          }
        })()
      : undefined;
    const resolvedDocumentTitle = createsCards
      ? await resolveDocumentTitleForCards(capturedToolContext)
      : assistantDocumentTitle;
    const missingDocumentDeckTitle = Boolean(
      createsCards
      && (capturedToolContext.isolated ? capturedToolContext.documentId : capturedToolContext.documentId ?? context?.documentId)
      && !getDocumentDeckName(resolvedDocumentTitle),
    );

    for (let index = 0; index < calls.length; index += 1) {
      if (!stillCurrent()) break;
      const call = calls[index];
      if (call.parameters.preview_only === true) {
        updateToolCall(messageId, index, { status: "success", result: { preview_only: true } });
        continue;
      }
      const createdCount = call.name === "batch_create_cards" && Array.isArray(call.parameters.cards)
        ? call.parameters.cards.length
        : 1;
      if (missingDocumentDeckTitle && CARD_CREATION_TOOL_NAMES.has(call.name)) {
        const error = "Could not resolve the document title, so the card was not saved without its document deck.";
        updateToolCall(messageId, index, { status: "error", result: error });
        results.push({ name: call.name, status: "error", count: createdCount, error });
        continue;
      }
      let parameters = normalizeToolParameters(call.name, call.parameters, resolvedDocumentTitle, capturedToolContext);

      // Attach section provenance to card-creation calls unless the call
      // already carries its own (per-card source beats the shared one).
      if (sourceArgs && CARD_CREATION_TOOL_NAMES.has(call.name) && !parameters.source) {
        parameters = { ...parameters, source: sourceArgs };
      }

      // If this is a card/extract call and we created decks earlier in this batch,
      // ensure the card tags include the deck names so tag-based filtering works.
      if (batchDeckNames.length > 0) {
        if (ATTACHABLE_TOOL_NAMES.has(call.name)) {
          const existingTags: string[] = Array.isArray(parameters.tags)
            ? parameters.tags.map((t: unknown) => String(t))
            : [];
          for (const deckName of batchDeckNames) {
            const normalized = deckName.toLowerCase();
            const hasMatch = existingTags.some(
              (t) => t.toLowerCase() === normalized || t.toLowerCase() === `deck:${normalized}`
            );
            if (!hasMatch) {
              existingTags.push(deckName);
            }
          }
          parameters = { ...parameters, tags: existingTags };
        }
      }

      if (CARD_CREATION_TOOL_NAMES.has(call.name)) {
        parameters = withCardCandidateIdentities(capturedToolContext.acceptanceId ?? messageId, index, { ...call, parameters });
        parameters.source_envelope = capturedToolContext.sourceEnvelope;
      }
      updateToolCall(messageId, index, { parameters });

      try {
        const result = await callAppMCPTool(call.name, parameters);
        // Batch receipts are authoritative even when the envelope is partial.
        if (call.name === "batch_create_cards") {
          const outcome = summarizeBatchCardResults(result, createdCount);
          const typeCounts = countSavedBatchCardTypes(result, Array.isArray(parameters.cards) ? parameters.cards : []);
          updateToolCall(messageId, index, { result, status: outcome.failed > 0 ? "error" : "success" });
          if (outcome.saved > 0) {
            results.push({
              name: call.name,
              status: "success",
              count: outcome.saved,
              qaCount: typeCounts.qa,
              clozeCount: typeCounts.cloze,
            });
          }
          if (outcome.failed > 0) results.push({ name: call.name, status: "error", count: outcome.failed, error: translateRecentFeature("i18nAudit.ui.some-cards-could-not-be-save.b64aa3d9") });
        } else if (result.isError) {
          updateToolCall(messageId, index, { result, status: "error" });
          results.push({ name: call.name, status: "error", count: createdCount, error: safeCardCreationError(result) });
        } else if (CARD_CREATION_TOOL_NAMES.has(call.name) && !extractPersistedCardId(result)) {
          const error = "The card could not be confirmed as saved.";
          updateToolCall(messageId, index, { result: error, status: "error" });
          results.push({ name: call.name, status: "error", count: 1, error });
        } else {
          updateToolCall(messageId, index, { result, status: "success" });
          results.push({
            name: call.name,
            status: "success",
            count: createdCount,
            ...(call.name === "create_qa_card" ? { qaCount: createdCount, clozeCount: 0 } : {}),
            ...(call.name === "create_cloze_card" ? { qaCount: 0, clozeCount: createdCount } : {}),
          });
        }

        // The extract was created directly by the Rust-side MCP tool, bypassing
        // api/extracts.ts's createExtract(), so patch the documentStore count
        // here too or the Documents grid shows a stale extractCount.
        if (call.name === "create_extract" && !result.isError) {
          const documentId = parameters.document_id as string | undefined;
          if (documentId) {
            void patchDocumentExtractCount(documentId, 1);
          }
        }

        // Sync deck creation to frontend store and track for card tagging
        if (call.name === "create_deck" && !result.isError) {
          try {
            const parsed = JSON.parse(result.content?.[0]?.text ?? "{}");
            if (parsed.success && parsed.name) {
              useStudyDeckStore.getState().addDeck(parsed.name, parsed.tags ?? [parsed.name]);
              batchDeckNames.push(parsed.name);
            }
          } catch { /* non-critical */ }
        }

        // Auto-create deck in frontend store from tags on card creation
        if (!result.isError && parameters.tags && Array.isArray(parameters.tags)) {
          for (const tag of parameters.tags as string[]) {
            const deckName = tag.startsWith("deck:") ? tag.slice(5) : null;
            if (deckName) {
              const store = useStudyDeckStore.getState();
              const baseName = deckName.replace(/\s*\([^)]*\)\s*$/, "").trim() || deckName;
              const documentId = persistedCardDocumentId(result) ??
                (typeof parameters.document_id === "string" && !parameters.document_id.startsWith("extract:")
                  ? parameters.document_id : undefined);
              // addDeck deduplicates by name and repairs an existing entry.
              // A document deck is document-scoped rather than tag-only, which
              // also includes older audiobook cards created without deck tags.
              store.addDeck(baseName, [baseName], documentId, documentId ? "all" : "tags");
            }
          }
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        updateToolCall(messageId, index, {
          result: errorMsg,
          status: "error",
        });
        results.push({ name: call.name, status: "error", count: createdCount, error: errorMsg });
      }
    }

    return results;
  };

  const updateToolCall = (messageId: string, index: number, updates: Partial<ToolCall>) => {
    setMessages((prev) =>
      prev.map((message) => {
        if (message.id !== messageId || !message.toolCalls) return message;
        const updatedCalls = message.toolCalls.map((call, callIndex) =>
          callIndex === index ? { ...call, ...updates } : call
        );
        return { ...message, toolCalls: updatedCalls };
      })
    );
  };

  const resolveDocumentTitleForCards = async (captured = toolExecutionContextRef.current): Promise<string | undefined> => {
    if (captured.documentTitle?.trim()) {
      return captured.documentTitle;
    }
    if (!captured.isolated && assistantDocumentTitle?.trim()) return assistantDocumentTitle;
    const documentId = captured.isolated ? captured.documentId : captured.documentId ?? context?.documentId;
    if (!documentId) return undefined;
    try {
      return (await getDocument(documentId))?.title?.trim() || undefined;
    } catch (error) {
      console.warn("[Assistant] Could not resolve document title for generated-card deck:", error);
      return undefined;
    }
  };

  const normalizeToolParameters = (
    toolName: string,
    parameters: Record<string, unknown>,
    documentTitleOverride?: string,
    captured = toolExecutionContextRef.current,
  ) => {
    return normalizeAssistantToolParameters(toolName, captured.isolated ? isolateCardActionParameters(parameters) : parameters, {
      documentId: captured.documentId,
      sourceEnvelope: captured.sourceEnvelope,
      documentTitle: documentTitleOverride ?? captured.documentTitle ?? (captured.isolated ? undefined : assistantDocumentTitle),
    });
  };

  const openChatCard = (artifact: ChatFlashcardArtifact) => {
    if (!artifact.persistedCardId) return;
    sessionStorage.setItem("plethora:pending-flashcard-id", artifact.persistedCardId);
    window.dispatchEvent(new CustomEvent("plethora:open-flashcard", {
      detail: { cardId: artifact.persistedCardId, artifact },
    }));
  };

  const findChatDeck = (name: string) => {
    const normalized = name.trim().toLowerCase();
    return useStudyDeckStore.getState().decks.find((deck) => deck.name.trim().toLowerCase() === normalized);
  };

  const createChatDeck = (name: string) => {
    const store = useStudyDeckStore.getState();
    store.addDeck(name, [name], context?.documentId, context?.documentId ? "all" : "tags");
    toast.success(translateRecentFeature("i18nAudit.ui.deck-created.92743129"), translateRecentFeature("i18nAudit.ui.var0-is-ready-in-review.97b13147", {var0: name}));
  };

  const openChatDeck = (name: string) => {
    const deck = findChatDeck(name);
    if (!deck) {
      toast.error(translateRecentFeature("i18nAudit.ui.deck-unavailable.765b1fc3"), translateRecentFeature("i18nAudit.ui.create-var0-first.e6a7f6b3", {var0: name}));
      return;
    }
    useReviewStore.getState().setSelectedDeckId(deck.id);
    useReviewStore.getState().setReviewTabMode("deck-manager");
    useTabsStore.getState().addTab({
      title: translateRecentFeature("tabs.review"),
      icon: "🧠",
      type: "review",
      content: ReviewTab,
      closable: true,
    });
  };

  const copyChatCards = async (artifacts: ChatFlashcardArtifact[]) => {
    const markdown = artifacts.map((artifact, index) => {
      if (artifact.type === "qa") {
        return `${index + 1}. **Q:** ${artifact.front}\n   **A:** ${artifact.back ?? ""}`;
      }
      return `${index + 1}. ${artifact.front}`;
    }).join("\n\n");
    const success = await copyToClipboard(markdown);
    if (success) toast.success(translateRecentFeature("i18nAudit.ui.flashcards-copied.b3aa636f"), translateRecentFeature("i18nAudit.ui.var0-card-var1-copied-to-the.7e1ef48a", {var0: artifacts.length, var1: artifacts.length === 1 ? "" : "s"}));
    else toast.error(translateRecentFeature("i18nAudit.ui.could-not-copy-flashcards.e157769d"));
    return success;
  };

  const retryChatCard = async (messageId: string, artifact: ChatFlashcardArtifact) => {
    const message = messages.find((item) => item.id === messageId);
    const call = message?.toolCalls?.[artifact.callIndex];
    if (!call || artifact.status !== "failed" || artifact.retryable === false || cardRetriesRef.current.has(`${messageId}:${artifact.callIndex}`)) return;
    cardRetriesRef.current.add(`${messageId}:${artifact.callIndex}`);
    const cards = Array.isArray(call.parameters.cards) ? call.parameters.cards : [];
    const candidateIndex = artifact.candidateIndex;
    const parameters = call.name === "batch_create_cards" && candidateIndex !== undefined
      ? { ...call.parameters, cards: [cards[candidateIndex]] } : call.parameters;
    updateToolCall(messageId, artifact.callIndex, { parameters: { ...call.parameters, retrying_candidate: candidateIndex ?? 0 } });
    try {
      const result = await callAppMCPTool(call.name, parameters);
      const merged = candidateIndex !== undefined
        ? mergeBatchCandidateResult(call.result, cards.length, candidateIndex, result, artifact.proposalId) : result;
      const failed = candidateIndex !== undefined ? summarizeBatchCardResults(merged, cards.length).failed > 0
        : result.isError || !extractPersistedCardId(result);
      updateToolCall(messageId, artifact.callIndex, { parameters: call.parameters, result: merged, status: failed ? "error" : "success" });
    } catch (error) {
      const failed = { results: [{ success: false, error: safeCardCreationError(error) }] };
      updateToolCall(messageId, artifact.callIndex, { parameters: call.parameters, status: "error", result: candidateIndex !== undefined
        ? mergeBatchCandidateResult(call.result, cards.length, candidateIndex, failed, artifact.proposalId) : safeCardCreationError(error) });
    } finally { cardRetriesRef.current.delete(`${messageId}:${artifact.callIndex}`); }
  };

  const buildToolInstruction = (tools: MCPTool[], isTwentyRules?: boolean) => {
    if (tools.length === 0) {
      return isTwentyRules
        ? `Answer normally. Tool calls are unavailable.\n\n${buildTwentyRulesSystemPrompt()}`
        : "Answer normally. Tool calls are unavailable.";
    }
    const toolNames = tools.map((tool) => tool.name).join(", ");
    const toolDescriptions = tools.map((tool) => `- **${tool.name}**: ${tool.description}`).join("\n");

    const cardToolNames = tools
      .filter((t) => t.name.includes("card") || t.name.includes("cloze") || t.name === "batch_create_cards")
      .map((t) => t.name)
      .join(", ");
    const sharedCardPolicy = buildFlashcardToolInstruction(tools.map((tool) => tool.name));
    const twentyRulesPolicy = isTwentyRules ? `\n\n${buildTwentyRulesSystemPrompt()}` : "";

    return `You are a helpful assistant with access to document content and tools. You can answer questions about the content AND create learning items from it.

**Available Tools**: ${toolNames}

${toolDescriptions}

${sharedCardPolicy}${twentyRulesPolicy}

## CRITICAL RULES — Respond vs. Act

**When the user asks to CREATE, SAVE, ADD, or MAKE something** — you MUST emit tool calls, NOT output raw JSON or markdown.
- "create flashcards", "make cards", "generate qa cards", "add flashcards" → use ${cardToolNames}
- "save this as an extract", "save this quote" → use create_extract
- "create a document" → use create_document
- "make cloze cards" → use create_cloze_card

**When the user asks a question or wants an explanation** — respond conversationally, NO tool calls.
- "what does this mean?", "explain X", "summarize this" → just answer in plain text

**NEVER output raw JSON, markdown tables, or bullet lists of flashcards.** ALWAYS use the tool_calls format below.

## Tool call format (REQUIRED — you MUST use EXACTLY this format):

Output a SINGLE JSON code block with ALL tool calls combined. When the user asks to both create a deck AND create cards, you MUST include BOTH the create_deck call AND every card call in the SAME block. Never split actions across multiple blocks.

\`\`\`tool_calls
{"tool_calls":[{"name":"tool_name","arguments":{"key":"value"}},{"name":"another_tool","arguments":{"key":"value"}}]}
\`\`\`

- The block MUST start with \`\`\`tool_calls and end with \`\`\`
- Include ALL actions in a SINGLE block — do NOT create partial output
- Each call has "name" (one of: ${toolNames}) and "arguments" (an object)
- For flashcards: use "question" and "answer" fields
- For cloze: use "text" field with {{cloze}} markers
- Do NOT include document_id — it is added automatically

## Example — user says "create a deck called Physics and add 2 flashcards":
\`\`\`tool_calls
{"tool_calls":[
  {"name":"create_deck","arguments":{"name":"Physics"}},
  {"name":"create_qa_card","arguments":{"question":"What is Newton's first law?","answer":"An object at rest stays at rest unless acted upon by a force."}},
  {"name":"create_qa_card","arguments":{"question":"What is the speed of light?","answer":"Approximately 299,792,458 meters per second."}}
]}
\`\`\`

Do NOT output flashcards as plain JSON arrays, markdown, or anything other than the tool_calls format above.`;
  };

  const handleHistoryNavigation = (direction: "up" | "down") => {
    const history = getUserInputHistory(messages);
    if (history.length === 0) return;

    if (direction === "up") {
      if (historyIndex === null) {
        historyDraftRef.current = input;
        setHistoryIndex(0);
        setInput(history[0]);
        return;
      }

      const nextIndex = Math.min(historyIndex + 1, history.length - 1);
      setHistoryIndex(nextIndex);
      setInput(history[nextIndex]);
      return;
    }

    if (historyIndex === null) return;

    if (historyIndex === 0) {
      setHistoryIndex(null);
      setInput(historyDraftRef.current);
      return;
    }

    const nextIndex = historyIndex - 1;
    setHistoryIndex(nextIndex);
    setInput(history[nextIndex]);
  };

  const handleInputChange = (value: string) => {
    dictation.onEdit();
    setInput(value);
    if (historyIndex === null) {
      historyDraftRef.current = value;
    }

    const textarea = textareaRef.current;
    const cursorPos = textarea ? textarea.selectionStart : value.length;
    const beforeCursor = value.slice(0, cursorPos);
    const hashMatch = beforeCursor.match(/#([^#\s]*)$/);

    if (hashMatch) {
      // Typing, pasting, or dictating `#` must arm the index even when no
      // focus event preceded it. The load effect keys on this flag.
      setSectionsArmed(true);
    }

    if (context?.type !== "document") {
      // `#` has no document to draw sections from in this context. Show the
      // popup with an explanation instead of silently doing nothing.
      if (hashMatch) {
        setShowSectionPopup(true);
        setSectionQuery(hashMatch[1]);
      } else {
        setShowSectionPopup(false);
        setSectionQuery("");
      }
      return;
    }

    if (hashMatch) {
      setShowSectionPopup(true);
      setSectionQuery(hashMatch[1]);
    } else {
      setShowSectionPopup(false);
      setSectionQuery("");
    }

    // SECTION_REGEX is global because the send path removes every mention.
    // RegExp.test() advances a global regex's lastIndex, though, so consecutive
    // keystrokes after inserting one token alternated true/false and silently
    // dropped the selected section while leaving the visible token in place.
    SECTION_REGEX.lastIndex = 0;
    const hasTokens = SECTION_REGEX.test(value);
    SECTION_REGEX.lastIndex = 0;
    if (!hasTokens && selectedSectionNodes.length > 0) {
      setSelectedSectionNodes([]);
    }
  };

  const handleSelectAssistantSection = (node: SectionNode) => {
    const textarea = textareaRef.current;
    const cursorPos = textarea?.selectionStart ?? input.length;
    const beforeCursor = input.slice(0, cursorPos);
    const hashMatch = beforeCursor.match(/#([^#\s]*)$/);
    if (hashMatch && textarea) {
      const hashPos = cursorPos - hashMatch[0].length;
      // Insert the node's stable id (rendered as its title chip by
      // renderUserMessageContent); a title token could be dropped by later
      // matching and can break when titles contain token characters.
      const token = `#{${node.id}}`;
      const newValue = input.slice(0, hashPos) + token + " " + input.slice(cursorPos);
      setInput(newValue);
      setSelectedSectionNodes((prev) => {
        if (prev.find((n) => n.id === node.id)) return prev;
        return [...prev, node];
      });
      setShowSectionPopup(false);
      setSectionQuery("");
      setTimeout(() => {
        const newPos = hashPos + token.length + 1;
        textarea.setSelectionRange(newPos, newPos);
        textarea.focus();
      }, 0);
      return;
    }

    // The Learning Agent's "Cards from this section" shortcut opens this
    // picker after submit when no section was selected. That path has no `#`
    // query to replace, so selecting a row must bind it directly and resume
    // the request that was waiting for a section.
    if (composerMode === "agent") {
      setSelectedSectionNodes([node]);
      setShowSectionPopup(false);
      setSectionQuery("");
      setAgentNotice(null);
      void handleSendAgentMessage(node);
    }
  };

  const handleRemoveAssistantSection = (id: string) => {
    const node = selectedSectionNodes.find((n) => n.id === id);
    setSelectedSectionNodes((prev) => prev.filter((n) => n.id !== id));
    if (node) {
      const newInput = input
        .replace(`#{${node.title}}`, "")
        .replace(`#{${node.id}}`, "")
        .replace(/\s{2,}/g, " ")
        .trim();
      setInput(newInput);
    }
  };

  const handleClearAssistantSectionQuery = () => {
    const textarea = textareaRef.current;
    const cursorPos = textarea ? textarea.selectionStart : input.length;
    const beforeCursor = input.slice(0, cursorPos);
    const hashMatch = beforeCursor.match(/#([^#\s]*)$/);
    if (hashMatch) {
      const hashPos = cursorPos - hashMatch[0].length;
      const nextValue = input.slice(0, hashPos + 1) + input.slice(cursorPos);
      setInput(nextValue);
      setTimeout(() => {
        const nextPos = hashPos + 1;
        textarea?.setSelectionRange(nextPos, nextPos);
        textarea?.focus();
      }, 0);
    }
    setSectionQuery("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (showSectionPopup) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        sectionPicker.next();
        return;
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        sectionPicker.previous();
        return;
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        sectionPicker.expandActive();
        return;
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        sectionPicker.collapseActive();
        return;
      } else if (e.key === "Enter" && sectionPicker.activeRow) {
        e.preventDefault();
        handleSelectAssistantSection(sectionPicker.activeRow.node);
        return;
      } else if (e.key === "Escape") {
        e.preventDefault();
        setShowSectionPopup(false);
        return;
      }
    }

    if (!e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && textareaRef.current) {
      if (e.key === "ArrowUp" && isCaretOnFirstLine(textareaRef.current)) {
        e.preventDefault();
        handleHistoryNavigation("up");
        return;
      }

      if (e.key === "ArrowDown" && isCaretOnLastLine(textareaRef.current)) {
        e.preventDefault();
        handleHistoryNavigation("down");
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
    if (e.key === "Tab" && showSectionPopup) {
      e.preventDefault();
      if (sectionPicker.activeRow?.hasChildren) {
        sectionPicker.toggleExpanded(sectionPicker.activeRow.node.id);
      }
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
    }
  };

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  };

  const handleResizeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const direction = e.key === "ArrowLeft" ? -1 : 1;
    const delta = position === "right" ? -direction * 24 : direction * 24;
    const newWidth = Math.max(ASSISTANT_MIN_WIDTH, Math.min(ASSISTANT_MAX_WIDTH, width + delta));
    setWidth(newWidth);
    localStorage.setItem(ASSISTANT_WIDTH_KEY, newWidth.toString());
    onWidthChange?.(newWidth);
  };

  // Sync external position prop
  useEffect(() => {
    if (externalPosition && externalPosition !== position) {
      setPosition(externalPosition);
    }
  }, [externalPosition]);

  const togglePosition = () => {
    const newPosition = position === "left" ? "right" : "left";
    setPosition(newPosition);
    localStorage.setItem(ASSISTANT_POSITION_KEY, newPosition);
    onPositionChange?.(newPosition);
  };

  const handleCopyMessage = async (message: Message) => {
    const conversationMessage: ConversationMessage = {
      role: message.role,
      content: message.role === "assistant" ? getAssistantAnswer(message.content) : message.content,
      timestamp: message.timestamp,
    };

    const title = context?.metadata?.title ||
      (context?.type === "document" ? "Document Discussion" :
        context?.type === "web" ? "Web Page Discussion" :
          "AI Conversation");

    const markdown = generateSingleMessageMarkdown(
      conversationMessage,
      title,
      context ? getContextMessage(context) : undefined
    );

    const success = await copyToClipboard(markdown);
    if (success) {
      setCopiedMessageId(message.id);
      setTimeout(() => setCopiedMessageId(null), 2000);
    }
  };

  const handleShareMessage = (message: Message) => {
    setShareMessage(message.role === "assistant"
      ? { ...message, content: getAssistantAnswer(message.content), thinking: undefined }
      : message);
    setIsShareDialogOpen(true);
  };

  const handleShareConversation = () => {
    setShareMessage(null);
    setIsShareDialogOpen(true);
  };

  // Convert internal messages to conversation messages for export
  const getConversationMessages = (): ConversationMessage[] => {
    return messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: m.role,
        content: m.role === "assistant" ? getAssistantAnswer(m.content) : m.content,
        timestamp: m.timestamp,
      }));
  };

  const renderUserMessageContent = (content: string, sectionsList: SectionNode[]) => {
    const re = /#{([^}]+)}/g;
    if (!re.test(content)) return content;

    re.lastIndex = 0;
    const matches: { index: number; length: number; token: string }[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(content)) !== null) {
      matches.push({ index: m.index, length: m[0].length, token: m[1] });
    }

    const elements: (string | ReactNode)[] = [];
    let lastIdx = 0;

    matches.forEach((item, idx) => {
      if (item.index > lastIdx) {
        elements.push(content.slice(lastIdx, item.index));
      }
      const matchedNode =
        sectionsList.find((s) => s.id === item.token || s.title === item.token) ||
        sectionsList.find(
          (s) => normalizeSectionTitleForMatch(s.title) === normalizeSectionTitleForMatch(item.token),
        );
      const label = matchedNode
        ? (matchedNode.breadcrumb.length > 0
            ? `${matchedNode.breadcrumb[matchedNode.breadcrumb.length - 1]} > ${matchedNode.title}`
            : matchedNode.title)
        : item.token.startsWith("section-")
          ? translateRecentFeature("i18nAudit.ui.section.a2be4212")
          : item.token;

      elements.push(
        <span
          key={`sec-${idx}`}
          className="inline-flex items-center gap-1 px-2 py-0.5 my-0.5 mx-0.5 rounded-full text-xs font-semibold bg-primary-foreground/20 text-primary-foreground border border-primary-foreground/30 align-baseline"
          title={matchedNode?.title || label}
        >
          <TextT className="w-3 h-3" />
          {label}
        </span>
      );
      lastIdx = item.index + item.length;
    });

    if (lastIdx < content.length) {
      elements.push(content.slice(lastIdx));
    }

    return <>{elements}</>;
  };

  const handleExtractText = async (text: string) => {
    if (!text.trim()) return;
    try {
      await createExtract({
        content: text.trim(),
        document_id: context?.documentId,
        source_url: context?.url,
        note: "Extracted from Assistant",
      });
      toast.success(translateRecentFeature("i18nAudit.ui.extract-saved-to-library.a44c5e00"));
    } catch (err) {
      toast.error(translateRecentFeature("i18nAudit.ui.failed-to-save-extract.ee1965fd"), err instanceof Error ? err.message : String(err));
    }
  };

  const handleEditUserMessage = (targetMessage: Message) => {
    const index = messages.findIndex((m) => m.id === targetMessage.id);
    if (index === -1) return;

    setInput(targetMessage.content);
    setMessages((prev) => prev.slice(0, index));
    textareaRef.current?.focus();
  };

  const handleDeleteMessage = (messageId: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
    toast.success(translateRecentFeature("i18nAudit.ui.message-deleted.5f2c20f7"));
  };

  const handleRetryMessage = (targetMessage: Message) => {
    if (targetMessage.action) {
      if (targetMessage.action.actionId === 'flashcards' && targetMessage.toolCalls?.length) return;
      runContextAction(targetMessage.action.actionId, targetMessage.action.target, targetMessage.action.parameters, targetMessage.action);
      return;
    }
    const index = messages.findIndex((m) => m.id === targetMessage.id);
    if (index === -1) return;

    let promptText = "";
    for (let i = index - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        promptText = messages[i].content;
        break;
      }
    }

    setMessages((prev) => prev.slice(0, index));
    if (promptText) {
      setInput(promptText);
      textareaRef.current?.focus();
    }
  };

  const handleRetryPodcastTurn = (targetMessage: Message) => {
    if (!isPodcastSession || isLoading || !targetMessage.podcastTurn ||
      !["failed", "interrupted", "stopped"].includes(targetMessage.podcastTurn.status)) return;
    setInput("");
    historyDraftRef.current = "";
    void submitAssistantRequest({
      requestContent: targetMessage.content,
      displayContent: targetMessage.content,
      reuseUserMessageId: targetMessage.id,
    });
  };

  const handleCopyEntireChat = async () => {
    if (messages.length === 0) return;
    const conversationMessages = getConversationMessages();
    const title =
      context?.metadata?.title ||
      (context?.type === "document"
        ? "Document Discussion"
        : context?.type === "web"
          ? "Web Page Discussion"
          : "AI Conversation");

    const markdown = conversationMessages
      .map((m) => `### ${m.role === "user" ? "User" : "Assistant"}\n\n${m.content}`)
      .join("\n\n---\n\n");

    const header = `# ${title}\n\n*Exported on ${new Date().toLocaleString()}*\n\n---\n\n`;
    const fullText = header + markdown;

    const success = await copyToClipboard(fullText);
    if (success) {
      toast.success(translateRecentFeature("i18nAudit.ui.entire-chat-copied-to-clipbo.cfe1f40a"));
    }
  };

  const archiveActiveMobileChat = useCallback(() => {
    if (!isMobileSession) return;
    const savedId = saveMobileChatToHistory(
      {
        id: activeMobileChatId,
        messages,
        scope,
        input,
        agentDraft,
      },
      t("assistant.history.untitled")
    );
    if (savedId) {
      setMobileHistoryEntries(readMobileChatHistory());
    void loadSyncedMobileChatHistory().then((merged) => {
      setMobileHistoryEntries(merged);
    });
    }
  }, [isMobileSession, activeMobileChatId, messages, scope, input, agentDraft, t]);

  const stopPodcastTurn = () => {
    if (!isPodcastSession) return;
    const attempt = invalidatePodcastEpisodeAttempt(sessionKey);
    if (!attempt) return;
    updateStoredPodcastTurnStatus(sessionKey, attempt.userMessageId, attempt.id, "stopped");
    setMessages(readStoredConversations()[sessionKey]?.messages ?? []);
    if (podcastAttemptRef.current === attempt.id) podcastAttemptRef.current = null;
    requestEpochRef.current += 1;
    actionFlightRef.current = null;
    setIsLoading(false);
    notifyPodcastConversationChanged(sessionKey);
  };

  const handleClearChat = () => {
    const hadVisibleMessages = isMobileSession && (messages.some((m) => m.role !== "system") || Boolean(agentDraft));
    if (isMobileSession) {
      archiveActiveMobileChat();
    }
    dictation.cancel();
    actionFlightRef.current = null;
    requestEpochRef.current += 1;
    agentAbortRef.current?.abort();
    agentAbortRef.current = null;
    setAgentProgress(null);
    setAgentDraft(undefined);
    setIsLoading(false);
    if (isPodcastSession) {
      invalidatePodcastEpisodeAttempt(sessionKey);
      podcastAttemptRef.current = null;
      updateStoredPodcastConversation(sessionKey, (conversation) => ({
        ...conversation,
        messages: [],
        input: "",
        scope: "chat",
        agentDraft: undefined,
      }));
      setInput("");
      setScope("chat");
      notifyPodcastConversationChanged(sessionKey);
    }
    setPinnedReply(null);
    setMessages([]);
    const siblingKey = getSiblingDocumentVideoKey(context, sessionKey);
    if (siblingKey) {
      const conversations = readStoredConversations();
      if (conversations[siblingKey]) {
        delete conversations[siblingKey];
        writeStoredConversations(conversations);
      }
    }
    if (isMobileSession) {
      setActiveMobileChatId(undefined);
      setMobileHistoryOpen(false);
      setInput("");
      setScope("chat");
      setPinnedSelection(null);
      setSelectedSectionNodes([]);
      clearAttachedImages();
      toast.success(
        hadVisibleMessages
          ? t("assistant.history.startedNew")
          : translateRecentFeature("i18nAudit.ui.chat-history-cleared.2730c0af")
      );
      return;
    }
    toast.success(translateRecentFeature("i18nAudit.ui.chat-history-cleared.2730c0af"));
  };

  const openMobileHistory = () => {
    if (!isMobilePresentation) return;
    if (activeMobileChatId && (messages.some((m) => m.role !== "system") || Boolean(agentDraft))) {
      saveMobileChatToHistory(
        { id: activeMobileChatId, messages, scope, input, agentDraft },
        t("assistant.history.untitled")
      );
    }
    setMobileHistoryEntries(readMobileChatHistory());
    void loadSyncedMobileChatHistory().then((merged) => {
      setMobileHistoryEntries(merged);
    });
    setIsSourceMenuOpen(false);
    setActionsMenuOpen(false);
    setIsComposerMenuOpen(false);
    setIsModelDropdownOpen(false);
    setMobileHistoryOpen(true);
    if (mobileSheet?.detent === "partial") mobileSheet.onToggleDetent();
  };

  const closeMobileHistory = () => setMobileHistoryOpen(false);

  const toggleMobileHistory = () => {
    if (mobileHistoryOpen) {
      closeMobileHistory();
    } else {
      openMobileHistory();
    }
  };

  const handleSelectMobileHistoryEntry = (entry: MobileChatHistoryEntry) => {
    if (entry.id === activeMobileChatId) {
      setMobileHistoryOpen(false);
      return;
    }
    archiveActiveMobileChat();
    dictation.cancel();
    actionFlightRef.current = null;
    requestEpochRef.current += 1;
    agentAbortRef.current?.abort();
    agentAbortRef.current = null;
    setAgentProgress(null);
    setIsLoading(false);
    setPinnedReply(null);
    setPinnedSelection(null);
    setSelectedSectionNodes([]);
    clearAttachedImages();
    setActiveMobileChatId(entry.id);
    setMessages(entry.messages as Message[]);
    setAgentDraft(entry.agentDraft);
    setScope(entry.scope);
    setInput(entry.input);
    historyDraftRef.current = entry.input;
    setHistoryIndex(null);
    setMobileHistoryOpen(false);
  };

  const handleDeleteMobileHistoryEntry = (id: string) => {
    const next = deleteMobileChatFromHistory(id);
    setMobileHistoryEntries(next);
    if (activeMobileChatId === id) {
      setActiveMobileChatId(undefined);
    }
  };

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, targetMessage?: Message) => {
      e.preventDefault();
      e.stopPropagation();

      const selectionText = window.getSelection()?.toString().trim() || "";
      const position = { x: e.clientX, y: e.clientY };
      const items: ContextMenuItem[] = [];

      // 1. Text Selection Actions
      if (selectionText) {
        items.push(
          {
            id: "extract-selection",
            label: translateRecentFeature("i18nAudit.ui.extract-selection.dc3a7f0f"),
            icon: <Quotes className="w-4 h-4" />,
            onClick: () => handleExtractText(selectionText),
          },
          {
            id: "copy-selection",
            label: translateRecentFeature("i18nAudit.ui.copy-selection.2fc32055"),
            icon: <Copy className="w-4 h-4" />,
            onClick: () => {
              copyToClipboard(selectionText);
              toast.success(translateRecentFeature("i18nAudit.ui.copied-selection-to-clipboar.ecfd884b"));
            },
          },
          {
            id: "ask-selection",
            label: translateRecentFeature("i18nAudit.ui.ask-about-selection.0ac93cf3"),
            icon: <ChatCircleText className="w-4 h-4" />,
            onClick: () => {
              if (!pinReplySelection()) {
                setInput((prev) => (prev ? `${prev}\n\n> ${selectionText}\n` : `> ${selectionText}\n`));
              }
              textareaRef.current?.focus();
            },
          },
          {
            id: "summarize-selection",
            label: translateRecentFeature("i18nAudit.ui.summarize-selection.c414fa88"),
            icon: <Sparkle className="w-4 h-4" />,
            onClick: () => {
              setInput(`Summarize this excerpt: "${selectionText}"`);
              textareaRef.current?.focus();
            },
          }
        );
      }

      // 2. Message Specific Actions
      if (targetMessage) {
        if (items.length > 0) {
          items.push({ id: "sep-msg-start", type: ContextMenuItemType.Separator, label: "" });
        }

        if (targetMessage.role === "assistant") {
          items.push(
            {
              id: "extract-message",
              label: translateRecentFeature("i18nAudit.ui.extract-message-content.ad912d65"),
              icon: <Quotes className="w-4 h-4" />,
              onClick: () => handleExtractText(getAssistantAnswer(targetMessage.content)),
            },
            {
              id: "copy-message-plain",
              label: translateRecentFeature("i18nAudit.ui.copy-text.700acf1e"),
              icon: <Copy className="w-4 h-4" />,
              onClick: () => {
                copyToClipboard(getAssistantAnswer(targetMessage.content));
                toast.success(translateRecentFeature("i18nAudit.ui.copied-message-text-to-clipb.45dc563b"));
              },
            },
            {
              id: "copy-message-md",
              label: translateRecentFeature("i18nAudit.ui.copy-as-markdown.54ced130"),
              icon: <FileText className="w-4 h-4" />,
              onClick: () => handleCopyMessage(targetMessage),
            },
            {
              id: "create-flashcards-from-message",
              label: t(ASSISTANT_MESSAGE_FLASHCARD_DISPLAY_KEY),
              icon: <Brain className="w-4 h-4" />,
              disabled: !canCreateFlashcardsFromMessage(targetMessage),
              onClick: () => handleCreateFlashcardsFromMessage(targetMessage),
            },
            {
              id: "share-message",
              label: translateRecentFeature("i18nAudit.ui.share-export.b4b6e415"),
              icon: <ShareNetwork className="w-4 h-4" />,
              onClick: () => handleShareMessage(targetMessage),
            },
            {
              id: "retry-message",
              label: translateRecentFeature("i18nAudit.ui.regenerate-response.71673a4d"),
              icon: <ArrowsClockwise className="w-4 h-4" />,
              onClick: () => handleRetryMessage(targetMessage),
            },
            { id: "sep-msg-del", type: ContextMenuItemType.Separator, label: "" },
            {
              id: "delete-message",
              label: translateRecentFeature("i18nAudit.ui.delete-message.bcbd976f"),
              icon: <Trash className="w-4 h-4 text-destructive" />,
              type: ContextMenuItemType.Danger,
              onClick: () => handleDeleteMessage(targetMessage.id),
            }
          );
        } else if (targetMessage.role === "user") {
          items.push(
            {
              id: "copy-user-prompt",
              label: translateRecentFeature("i18nAudit.ui.copy-prompt.640e48ba"),
              icon: <Copy className="w-4 h-4" />,
              onClick: () => {
                copyToClipboard(targetMessage.content);
                toast.success(translateRecentFeature("i18nAudit.ui.copied-prompt-to-clipboard.73322186"));
              },
            },
            {
              id: "edit-user-prompt",
              label: translateRecentFeature("i18nAudit.ui.edit-resend.62680bff"),
              icon: <Pencil className="w-4 h-4" />,
              onClick: () => handleEditUserMessage(targetMessage),
            },
            { id: "sep-user-del", type: ContextMenuItemType.Separator, label: "" },
            {
              id: "delete-user-msg",
              label: translateRecentFeature("i18nAudit.ui.delete-message.bcbd976f"),
              icon: <Trash className="w-4 h-4 text-destructive" />,
              type: ContextMenuItemType.Danger,
              onClick: () => handleDeleteMessage(targetMessage.id),
            }
          );
        }
      }

      // 3. General Chat Actions
      if (items.length > 0) {
        items.push({ id: "sep-general", type: ContextMenuItemType.Separator, label: "" });
      }

      items.push(
        {
          id: "copy-entire-chat",
          label: translateRecentFeature("i18nAudit.ui.copy-entire-chat.ac77063c"),
          icon: <Copy className="w-4 h-4" />,
          disabled: messages.length === 0,
          onClick: handleCopyEntireChat,
        },
        {
          id: "clear-chat-history",
          label: translateRecentFeature("i18nAudit.ui.clear-chat-history.8a4dc0cb"),
          icon: <Trash className="w-4 h-4 text-destructive" />,
          type: ContextMenuItemType.Danger,
          disabled: messages.length === 0,
          onClick: handleClearChat,
        }
      );

      assistantContextMenu.showMenu(position, items);
    },
    [assistantContextMenu, context, messages, pinReplySelection]
  );

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isResizing) {
        let newWidth: number;
        if (position === "right") {
          // Panel on right: width = screen width - mouse X
          newWidth = window.innerWidth - e.clientX;
        } else {
          // Panel on left: width = mouse X
          newWidth = e.clientX;
        }
        if (newWidth >= ASSISTANT_MIN_WIDTH && newWidth <= ASSISTANT_MAX_WIDTH) {
          setWidth(newWidth);
          localStorage.setItem(ASSISTANT_WIDTH_KEY, newWidth.toString());
          onWidthChange?.(newWidth);
        }
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    }

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing, position, onWidthChange]);

  if (isCollapsed) {
    return (
      <div className={`flex flex-col h-full min-h-0 overflow-hidden bg-card ${position === "right" ? "border-l" : "border-r"} border-border relative ${className}`}>
        <button
          onClick={() => setIsCollapsed(false)}
          className="p-2 hover:bg-muted transition-colors"
          title={translateRecentFeature("i18nAudit.ui.open-assistant.821916a8")}
        >
          {position === "right" ? (
            <CaretLeft className="w-4 h-4 text-foreground" />
          ) : (
            <CaretRight className="w-4 h-4 text-foreground" />
          )}
        </button>
      </div>
    );
  }

  const currentProvider = providers.find((p) => p.id === effectiveProvider);

  const handleProviderChange = (providerId: AssistantProviderId) => {
    setProviderOverride({ provider: providerId, defaultAtSelection: defaultSelection });
    setSelectedProvider(providerId);
    onProviderChange?.(providerId);
  };

  const canSend = (input.trim().length > 0 || attachedImages.length > 0) && !isLoading;
  const mobileSheet = mobilePresentation?.sheet;
  const openActionMenu = () => {
    setIsSourceMenuOpen(false); setIsModelDropdownOpen(false); setMobileHistoryOpen(false); setMenuStartsAtActions(true);
    if (mobilePresentation) setIsComposerMenuOpen(open => !open); else setActionsMenuOpen(open => !open);
  };
  const actionProps = { cardToolsReady: availableTools.some(tool => CARD_ACTION_TOOLS.has(tool.name)), resolution: actionResolution, scope, providerReady: actionProviderReady, busy: isLoading, onRun: runContextAction };
  const renderActionMenu = (query: string) => <ContextActionMenu {...actionProps} query={query} onSelectTarget={key => setManualActionTarget({ owner: actionOwner, key })} onSetup={() => { closeActionsMenu(); handleOpenSettingsToAI(); }} />;
  const showActionStrip = composerMode === 'chat' && (!mobilePresentation || (actionResolution.target && !input.trim() && !attachedImages.length && !isInputFocused && dictation.phase === 'idle' && !isLoading && !isComposerMenuOpen && context?.status !== "loading" && context?.transcriptStatus !== "loading" && !mobilePresentation.actionsSuppressed));
  // The mobile header source chip already carries document/web context, so the
  // banner only survives on phones when it shows actionable transcript state.
  const showContextBanner = Boolean(context) && (!isMobilePresentation || isThreadContext
    || (context?.type === "video" && (context.transcriptStatus === "loading" || context.transcriptStatus === "failed" || context.transcriptStatus === "partial" || !context.content?.trim())));
  const mobileModelPickerOpen = isMobilePresentation && isModelDropdownOpen;

  const toggleModelPicker = () => {
    if (isModelDropdownOpen) {
      closeModelPicker();
      return;
    }
    setIsSourceMenuOpen(false);
    setActionsMenuOpen(false);
    setMobileHistoryOpen(false);
    setIsModelDropdownOpen(true);
    if (isMobilePresentation) {
      setIsComposerMenuOpen(false);
      // The body picker needs room for several provider rows; the partial stop
      // is only about half the viewport. The user can still collapse it.
      if (mobileSheet?.detent === "partial") mobileSheet.onToggleDetent();
    }
  };

  const handleSelectProviderFromPicker = (providerId: AssistantProviderId) => {
    handleProviderChange(providerId);
    closeModelPicker();
  };

  const handleConfigureProviderFromPicker = () => {
    handleOpenSettingsToAI();
    closeModelPicker();
  };

  return (
    <div
      ref={panelRef}
      data-assistant-panel="true"
      data-paper-surface="chrome" className={`flex flex-col h-full max-h-full min-h-0 overflow-hidden bg-card ${position === "right" ? "border-l" : "border-r"} border-border relative ${className}`}
      style={{ width: fillContainer ? "100%" : isCollapsed ? "auto" : width, containerType: "size" }}
      onContextMenu={(e) => handleContextMenu(e)}
    >
      {/* Mode is primary; answer sources live beside the composer. */}
      <div data-assistant-toolbar className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
        {mobileSheet?.source && (
          <div data-testid="mobile-assistant-source" className="flex min-w-0 basis-32 flex-1 items-center gap-1 rounded-full bg-muted/50 pe-1 ps-2.5">
            <span className="min-w-0 flex-1 truncate text-xs text-foreground/90">{composerMode === "chat" && actionResolution.target ? labelActionTarget(actionResolution.target) : mobileSheet.source.title}</span>
            <button type="button" onClick={mobileSheet.source.onToggle} className="md-state min-h-8 shrink-0 rounded-full px-2 text-[11px] font-medium text-primary">
              {t(mobileSheet.source.removed ? "assistant.sourceAttach" : "assistant.sourceRemove")}
            </button>
          </div>
        )}
        {!mobilePresentation && (
          <div className="flex items-center gap-2">
            <ChatCircle className="w-4 h-4 text-primary" />
            <div className="min-w-0"><h2 className="text-sm font-semibold text-foreground">{translateRecentFeature("i18nAudit.ui.assistant.26065da4")}</h2>{!showContextBanner && actionResolution.target && <p className="max-w-44 truncate text-xs text-on-surface-variant" title={labelActionTarget(actionResolution.target)}>{labelActionTarget(actionResolution.target)}</p>}</div>
          </div>
        )}
        <div className={mobilePresentation ? "contents" : "ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1"}>
          {/* Share Conversation Button (desktop; the mobile menu owns this action) */}
          {!mobilePresentation && messages.length > 0 && (
            <button
              onClick={handleShareConversation}
              className="p-1.5 hover:bg-muted transition-colors rounded mr-1"
              title={translateRecentFeature("i18nAudit.ui.share-conversation.7048f5c7")}
            >
              <ShareNetwork className="w-4 h-4 text-foreground" />
            </button>
          )}
          {/* Breathing CSS Animation */}
          <style>{`
            @keyframes breathing-glow {
              0%, 100% {
                opacity: 0.55;
                transform: scale(0.92);
              }
              50% {
                opacity: 1;
                transform: scale(1.1);
              }
            }
            .breathing-pulse {
              animation: breathing-glow 2.2s infinite ease-in-out;
            }
          `}</style>

          {/* Model Status Pill & Selector */}
          <div className={mobilePresentation ? "contents" : "relative flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1"}>
            <div className={mobilePresentation ? "contents" : "relative min-w-0 max-w-full"}>
              <button
                ref={modelPickerTriggerRef}
                type="button"
                onClick={toggleModelPicker}
                aria-haspopup={mobilePresentation ? undefined : "menu"}
                aria-expanded={isModelDropdownOpen}
                aria-label={mobilePresentation ? `${t("assistant.composer.model")}: ${(() => {
                  const activeConfig = actionProvider;
                  return getFriendlyModelName(effectiveProvider, activeConfig?.model);
                })()}` : undefined}
                className={`
                  flex items-center gap-1.5 rounded-full text-xs font-semibold
                  bg-background border border-border shadow-sm transition-all duration-200
                  hover:bg-muted/80 cursor-pointer select-none active:scale-[0.98]
                  ${mobilePresentation ? "min-h-10 gap-1 px-2" : "px-2.5 py-1"}
                  ${isModelDropdownOpen ? "border-primary ring-2 ring-primary/10 bg-muted/30" : ""}
                `}
                title={effectiveProvider === "chatgpt-plan" ? "Using ChatGPT plan" : translateRecentFeature("i18nAudit.ui.change-active-ai-model.bbc02d05")}
              >
                {/* Pulsing indicator dot */}
                {!mobilePresentation && <span className="relative flex h-1.5 w-1.5">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    effectiveProvider === "openai" ? "bg-emerald-400" :
                    effectiveProvider === "anthropic" ? "bg-orange-400" :
                    effectiveProvider === "ollama" ? "bg-cyan-400" :
                    effectiveProvider === "custom" ? "bg-teal-400" :
                    isAppleFmAssistantProvider(effectiveProvider) ? "bg-slate-400" : "bg-purple-400"
                  }`}></span>
                  <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${
                    effectiveProvider === "openai" ? "bg-emerald-500" :
                    effectiveProvider === "anthropic" ? "bg-orange-500" :
                    effectiveProvider === "ollama" ? "bg-cyan-500" :
                    effectiveProvider === "custom" ? "bg-teal-500" :
                    isAppleFmAssistantProvider(effectiveProvider) ? "bg-slate-500" : "bg-purple-500"
                  }`}></span>
                </span>}

                {/* Icon */}
                {(() => {
                  const activeProvObj = providers.find(p => p.id === effectiveProvider);
                  if (!activeProvObj) return null;
                  return <activeProvObj.icon className={`w-3 h-3 ${activeProvObj.color}`} />;
                })()}

                {/* Active Model Name (desktop; the mobile pill stays icon-sized) */}
                {!mobilePresentation && <span className="truncate text-foreground/90 font-medium tracking-tight max-w-[110px]">
                  {(() => {
                    const activeConfig = actionProvider;
                    return getFriendlyModelName(effectiveProvider, activeConfig?.model);
                  })()}
                </span>}

                {/* Chevron */}
                <CaretDown className={`w-3 h-3 text-muted-foreground transition-transform duration-200 ${
                  isModelDropdownOpen ? "transform rotate-180" : ""
                }`} />
              </button>

              {effectiveProvider === "chatgpt-plan" && !mobilePresentation && (
                <a className="text-xs text-muted-foreground underline" href="https://chatgpt.com/settings/usage"
                  target="_blank" rel="noreferrer">ChatGPT plan usage</a>
              )}
              {/* Desktop AI Engine Center menu — mobile uses the in-sheet picker below. */}
              {!isMobilePresentation && isModelDropdownOpen && (
                <>
                  {/* Backdrop overlay to close dropdown */}
                  <div
                    data-assistant-model-backdrop
                    className="fixed inset-0 z-40 bg-transparent"
                    onClick={closeModelPicker}
                  />

                  {/* Dropdown Menu container */}
                  <div ref={desktopModelMenuRef} data-assistant-model-menu className={`
                    absolute top-full mt-2 flex min-h-0 w-72 flex-col overflow-hidden z-50 transition-none
                    glass-panel-heavy rounded-xl border border-glass-border/40 shadow-glass-lg
                    p-3 select-none animate-in fade-in slide-in-from-bottom-2 duration-150
                    bg-card/95 backdrop-blur-md
                  `}>
                    <AssistantModelPicker
                      variant="desktop"
                      providers={providers}
                      configuredProviders={configuredProvidersList}
                      activeProvider={effectiveProvider}
                      getStatus={getProviderStatus}
                      onSelect={handleSelectProviderFromPicker}
                      onConfigure={handleConfigureProviderFromPicker}
                      onClose={closeModelPicker}
                      returnFocusRef={modelPickerTriggerRef}
                    />
                  </div>
                </>
              )}
            </div>

            {offerAntigravityChat && (
              <button type="button" className="md-state min-h-10 rounded-full px-3 text-xs text-muted-foreground"
                onClick={() => setAntigravityOpen(true)}>Antigravity chat</button>
            )}
            {offerAntigravityChat && antigravityOpen && <AntigravityChatDialog onClose={() => setAntigravityOpen(false)} />}
            {/* Explicit secondary Learning Agent mode. Ordinary chat is the
                default; this only selects the agent path on submit. */}
            <div
              role="group"
              aria-label={t("assistant.answerFrom.modeLabel")}
              data-assistant-mode-toggle
              className={`inline-flex min-w-0 max-w-full flex-wrap items-center rounded-full border border-border bg-muted/40 p-0.5 ${mobilePresentation ? "order-last w-full" : ""}`}
            >
              <button
                type="button"
                aria-label={t("assistant.mode.chat")}
                aria-pressed={composerMode === "chat"}
                onClick={() => {
                  setIsSourceMenuOpen(false);
                  setComposerMode("chat");
                  setAgentScope(undefined);
                  setAgentNotice(null);
                }}
                disabled={isLoading}
                className={`md-state rounded-full font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 min-h-10 [@media(pointer:coarse)]:min-h-12 px-2.5 text-xs whitespace-normal ${composerMode === "chat" ? "bg-background text-foreground" : "text-muted-foreground"}`}
              >
                {t("assistant.mode.chat")}
              </button>
              <button
                type="button"
                aria-pressed={composerMode === "agent"}
                aria-label={t("assistant.mode.agent")}
                data-agent-mode-toggle
                onClick={() => {
                  if (agentUnavailableReason) {
                    setAgentNotice(
                      t("assistant.mode.unavailable", { reason: agentUnavailableReason })
                    );
                    return;
                  }
                  setIsSourceMenuOpen(false);
                  setIsComposerMenuOpen(false);
                  setComposerMode("agent");
                }}
                disabled={isLoading}
                title={
                  agentUnavailableReason
                    ? t("assistant.mode.unavailable", { reason: agentUnavailableReason })
                    : t("assistant.mode.agentHint")
                }
                className={`md-state inline-flex items-center gap-1 rounded-full font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 min-h-10 [@media(pointer:coarse)]:min-h-12 px-2.5 text-xs whitespace-normal ${composerMode === "agent" ? "bg-background text-foreground" : "text-muted-foreground"}`}
              >
                <Lightbulb className="h-3 w-3" aria-hidden="true" />
                {t("assistant.mode.agent")}
              </button>
            </div>
          </div>
          {/* Mobile chat history & new chat controls */}
          {mobilePresentation && (
            <>
              <button
                ref={historyTriggerRef}
                type="button"
                onClick={toggleMobileHistory}
                aria-expanded={mobileHistoryOpen}
                aria-label={t("assistant.history.title")}
                className={`md-state flex min-h-10 min-w-10 items-center justify-center rounded-full ${mobileHistoryOpen ? "bg-muted text-primary" : "text-foreground"}`}
              >
                <ClockCounterClockwise size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleClearChat}
                aria-label={t("assistant.history.newChat")}
                className="md-state flex min-h-10 min-w-10 items-center justify-center rounded-full text-foreground"
              >
                <NotePencil size={18} aria-hidden="true" />
              </button>
            </>
          )}
          {/* Mobile expand/collapse — the handle also toggles, this keeps an explicit control. */}
          {mobileSheet?.hasPartial && <button
            type="button"
            aria-label={mobileSheet.detent === "partial" ? t("assistant.expandSheet") : t("assistant.collapseSheet")}
            onClick={mobileSheet.onToggleDetent}
            className="md-state flex min-h-12 min-w-12 items-center justify-center rounded-full"
          >
            {mobileSheet.detent === "partial" ? <ArrowsOutSimple size={20} aria-hidden="true" /> : <ArrowsInSimple size={20} aria-hidden="true" />}
          </button>}
          {/* Mobile close — the only persistent sheet control besides the handle. */}
          {mobilePresentation && <button
            ref={mobileSheet?.closeRef}
            type="button"
            onClick={mobileSheet?.onClose}
            aria-label={t("assistant.close")}
            className="md-state flex min-h-12 min-w-12 items-center justify-center rounded-full"
          >
            <X size={20} aria-hidden="true" />
          </button>}
          {/* Position Toggle Button */}
          {!mobilePresentation && <><button
            onClick={togglePosition}
            className="p-1.5 hover:bg-muted transition-colors rounded"
            title={position === "right" ? translateRecentFeature("i18nAudit.ui.move-to-left-side.ec471386") : translateRecentFeature("i18nAudit.ui.move-to-right-side.a3127470")}
          >
            {position === "right" ? (
              <SidebarSimple className="w-4 h-4 text-foreground" />
            ) : (
              <SidebarSimple className="w-4 h-4 text-foreground" />
            )}
          </button>
          <button
            onClick={() => setIsCollapsed(true)}
            className="p-1.5 hover:bg-muted transition-colors rounded"
            title={translateRecentFeature("i18nAudit.ui.collapse.b5ec8b4f")}
          >
            {position === "right" ? (
              <CaretRight className="w-4 h-4 text-foreground" />
            ) : (
              <CaretLeft className="w-4 h-4 text-foreground" />
            )}
          </button>
          </>}
        </div>
      </div>

      {/* Mobile AI Engine picker — an in-flow sheet body, never an overlay. */}
      {mobileModelPickerOpen && (
        <AssistantModelPicker
          variant="mobile"
          className="mx-2 mb-2 overflow-hidden rounded-2xl border border-border bg-surface-container-high"
          providers={providers}
          configuredProviders={configuredProvidersList}
          activeProvider={effectiveProvider}
          getStatus={getProviderStatus}
          onSelect={handleSelectProviderFromPicker}
          onConfigure={handleConfigureProviderFromPicker}
          onClose={closeModelPicker}
          returnFocusRef={modelPickerTriggerRef}
        />
      )}

      {/* Mobile Chat History — an in-flow sheet body, never an overlay. */}
      {isMobilePresentation && mobileHistoryOpen && !mobileModelPickerOpen && (
        <MobileChatHistory
          className="mx-2 mb-2"
          entries={mobileHistoryEntries}
          activeChatId={activeMobileChatId}
          onSelect={handleSelectMobileHistoryEntry}
          onDelete={handleDeleteMobileHistoryEntry}
          onNewConversation={handleClearChat}
          onClose={closeMobileHistory}
          returnFocusRef={historyTriggerRef}
        />
      )}

      {/* Context Banner */}
      {showContextBanner && !mobileModelPickerOpen && !mobileHistoryOpen && (
        <div className="px-3 py-2 bg-muted/50 border-b border-border text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            {context.type === "document" && <TextT className="w-3 h-3" />}
            {context.type === "web" && <Code className="w-3 h-3" />}
            <span data-assistant-action-target>{composerMode === "chat" && actionResolution.target ? labelActionTarget(actionResolution.target) : getContextMessage(context)}</span>
            {isThreadContext ? (
              <span className="ml-auto px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 font-medium text-[10px]">
                {translateRecentFeature("i18nAudit.ui.scope-this-x-thread.b2fe4c1a")}</span>
            ) : context.type === "video" ? (
              <span className="ml-auto text-[10px] uppercase tracking-wide text-muted-foreground/80">
                {context.transcriptStatus === "loading" ? translateRecentFeature("i18nAudit.ui.loading-transcript.5678e908") : context.transcriptStatus === "failed" ? translateRecentFeature("i18nAudit.ui.transcript-failed.54e7f1ab") : context.transcriptStatus === "partial" ? translateRecentFeature("i18nAudit.ui.partial-transcript.f24b805b") : context.content?.trim() ? translateRecentFeature("i18nAudit.ui.transcript-ready.ab62c110") : translateRecentFeature("i18nAudit.ui.transcript-unavailable.f0d4736c")}
                {context.transcriptStatus === "failed" && context.retryTranscript && <button type="button" onClick={context.retryTranscript} className="ml-2 underline">{translateRecentFeature("assistant.actions.retry")}</button>}
              </span>
            ) : null}
          </div>
        </div>
      )}

      {!mobileModelPickerOpen && !mobileHistoryOpen && composerMode === "chat" && suggestSwitchToChat && scope !== "chat" && <button type="button" onClick={() => { setScope("chat"); setSuggestSwitchToChat(false); }} className="md-state min-h-10 px-3 text-sm text-primary underline focus-visible:ring-2 focus-visible:ring-primary">{t("assistant.answerFrom.useGeneralKnowledge")}</button>}
      {/* Messages */}
      <div
        data-assistant-messages
        ref={messagesContainerRef}
        onScroll={conversationScroll.onScroll}
        className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 space-y-4 ${mobileModelPickerOpen || mobileHistoryOpen ? "hidden" : ""}`}
      >
        {messages.filter((m) => m.role !== "system").length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-6 space-y-4">
            <Sparkle className="w-8 h-8 mx-auto mb-2 opacity-50 text-primary" />
            <div>
              <p className="font-medium text-foreground">
                {isThreadContext ? translateRecentFeature("i18nAudit.ui.analyze-x-thread.512e242b") : t("assistant.actions.startReading")}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isThreadContext ? translateRecentFeature("i18nAudit.ui.instant-summary-key-insights.8c9cbf34") : translateRecentFeature("i18nAudit.ui.i-have-context-of-what-you-r.4ca5e09f")}
              </p>
            </div>

            {isThreadContext && (
              <div className="flex flex-col gap-2 pt-2 px-2 max-w-xs mx-auto">
                <button
                  onClick={() => {
                    const prompt = translateRecentFeature("i18nAudit.ui.please-provide-a-comprehensi.38bbda2b");
                    setInput(prompt);
                    setTimeout(() => {
                      textareaRef.current?.focus();
                    }, 0);
                  }}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-border/80 bg-background hover:bg-muted/60 text-left text-xs transition-colors group"
                >
                  <div className="flex items-center gap-2 font-medium text-foreground">
                    <FileText className="w-4 h-4 text-blue-500" />
                    <span>{translateRecentFeature("i18nAudit.ui.summary.8e982945")}</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground group-hover:text-primary">{translateRecentFeature("i18nAudit.ui.overview-key-points.ba2435f2")}</span>
                </button>

                <button
                  onClick={() => {
                    const prompt = translateRecentFeature("i18nAudit.ui.please-analyze-this-x-twitte.6afe1fcc");
                    setInput(prompt);
                    setTimeout(() => {
                      textareaRef.current?.focus();
                    }, 0);
                  }}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-border/80 bg-background hover:bg-muted/60 text-left text-xs transition-colors group"
                >
                  <div className="flex items-center gap-2 font-medium text-foreground">
                    <Lightbulb className="w-4 h-4 text-amber-500" />
                    <span>{translateRecentFeature("i18nAudit.ui.insights.607dc48b")}</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground group-hover:text-primary">{translateRecentFeature("i18nAudit.ui.claims-takeaways.f415745a")}</span>
                </button>

                <button
                  onClick={() => {
                    const prompt = translateRecentFeature("i18nAudit.ui.20rules-formulate-atomic-fla.3f716073");
                    setInput(prompt);
                    setTimeout(() => {
                      textareaRef.current?.focus();
                    }, 0);
                  }}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-border/80 bg-background hover:bg-muted/60 text-left text-xs transition-colors group"
                >
                  <div className="flex items-center gap-2 font-medium text-foreground">
                    <Brain className="w-4 h-4 text-purple-500" />
                    <span>{translateRecentFeature("i18nAudit.ui.flashcards-20rules.bd7616ba")}</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground group-hover:text-primary">{translateRecentFeature("i18nAudit.ui.atomic-cards.e0a88e73")}</span>
                </button>

                <button
                  onClick={() => {
                    const prompt = translateRecentFeature("i18nAudit.ui.what-are-the-most-important-.8047db41");
                    setInput(prompt);
                    setTimeout(() => {
                      textareaRef.current?.focus();
                    }, 0);
                  }}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-border/80 bg-background hover:bg-muted/60 text-left text-xs transition-colors group"
                >
                  <div className="flex items-center gap-2 font-medium text-foreground">
                    <ChatCircleText className="w-4 h-4 text-emerald-500" />
                    <span>{translateRecentFeature("i18nAudit.ui.ask-questions.7d483e07")}</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground group-hover:text-primary">{translateRecentFeature("i18nAudit.ui.q-a-mode.1f7cf052")}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          messages.map((message) => {
            const hasTextContent = Boolean(message.content && message.content.trim().length > 0);
            const hasThinking = Boolean(message.thinking && message.thinking.trim().length > 0);
            const hasImages = Boolean(message.images && message.images.length > 0);
            const hasToolCalls = Boolean(message.toolCalls && message.toolCalls.length > 0);
            const hasArtifacts = Boolean(
              message.agentRun || message.quiz || message.action || message.generationFailure
            );
            const hasBubble = hasTextContent || hasThinking || hasImages;

            // Suppress empty assistant chat bubbles/messages if content is empty/whitespace-only and there are no tool calls, attachments, or artifacts
            if (message.role === "assistant" && !hasBubble && !hasToolCalls && !hasArtifacts) {
              return null;
            }

            return (
            <div
              key={message.id}
              data-assistant-message-id={message.id}
              data-assistant-reply-id={message.role === "assistant" ? message.id : undefined}
              className={`flex flex-col w-full min-w-0 group ${message.role === "user" ? "items-end" : "items-start"
                }`}
              onContextMenu={(e) => handleContextMenu(e, message)}
            >
              {/* Message Header */}
              <div className="flex items-center gap-2 mb-1">
                {message.role === "system" && (
                  <Gear className="w-3 h-3 text-muted-foreground" />
                )}
                {message.role === "assistant" && (
                  <>
                    {effectiveProvider === "openai" && <Sparkle className="w-3 h-3 text-green-500" />}
                    {effectiveProvider === "anthropic" && <ChatCircle className="w-3 h-3 text-orange-500" />}
                    {effectiveProvider === "ollama" && <Code className="w-3 h-3 text-blue-500" />}
                    {effectiveProvider === "openrouter" && <Gear className="w-3 h-3 text-purple-500" />}
                  </>
                )}
                <span className="text-xs text-muted-foreground">
                  {message.role === "user"
                    ? translateRecentFeature("i18nAudit.ui.you.93c8e3db")
                    : message.role === "system"
                      ? translateRecentFeature("i18nAudit.ui.system.9abb4fd4")
                      : currentProvider?.name || t("i18nAudit.ui.assistant.26065da4")}
                </span>
                <span className="text-xs text-muted-foreground">
                  {new Date(message.timestamp).toLocaleTimeString()}
                </span>
              </div>

              {/* Message Content */}
              {hasBubble && (
                <div
                  className={`max-w-[85%] min-w-0 break-words px-3 py-2 rounded-lg text-sm ${message.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : message.role === "system"
                      ? "bg-muted text-muted-foreground"
                      : "bg-muted text-foreground"
                    }`}
                >
                  {/* Image thumbnails for user messages */}
                  {message.images && message.images.length > 0 && (
                    <div className="flex gap-1.5 flex-wrap mb-1.5">
                      {message.images.map((img) => (
                        <img
                          key={img.id}
                          src={img.dataUrl}
                          alt={img.fileName || t("i18nAudit.ui.attached-image.58fa6567")}
                          className="max-w-[120px] max-h-[120px] rounded-md object-cover cursor-pointer hover:opacity-80 transition-opacity"
                          onClick={() => window.open(img.dataUrl, "_blank")}
                        />
                      ))}
                    </div>
                  )}
                  {message.role === "user" ? (
                    renderUserMessageContent(message.content, assistantSectionFlat)
                  ) : (
                    <>
                      <AssistantResponseContent content={message.content} thinking={message.thinking} onTimestampClick={context?.type === "video" ? (seconds) => window.dispatchEvent(new CustomEvent("plethora:assistant-seek", { detail: { documentId: message.provenance?.sourceId ?? context.documentId, seconds } })) : undefined} />
                      {Array.isArray(message.pdfPageCitations) && message.pdfPageCitations.length > 0 &&
                        <PdfAssistantCitations citations={message.pdfPageCitations} getSource={context?.getPdfPageSource} />}
                      {(() => {
                        const badgeText = getCoverageBadgeText({
                          coverage: message.sourceCoverage,
                          diagnostics: message.diagnostics,
                          duration: context?.metadata?.duration ?? (context?.type === "video" ? Number(context?.metadata?.duration) : undefined),
                          isVideo: context?.type === "video" || Boolean(context?.transcriptStatus),
                        });
                        if (!badgeText) return null;
                        return (
                          <div data-testid="assistant-coverage-badge" className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium bg-muted/60 text-muted-foreground border border-border/40">
                            <span>{badgeText}</span>
                          </div>
                        );
                      })()}
                    </>
                  )}
                  {message.podcastTurn?.status === "pending" && !isLoading && (
                    <div className="mt-1 text-xs opacity-75" role="status">Waiting for the reply to finish</div>
                  )}
                </div>
              )}

              {message.role === "user" && message.podcastTurn &&
                ["failed", "interrupted", "stopped"].includes(message.podcastTurn.status) && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>
                      {message.podcastTurn.status === "failed"
                        ? "Reply failed"
                        : message.podcastTurn.status === "interrupted"
                          ? "Reply interrupted"
                          : "Reply stopped"}
                    </span>
                    <button type="button" disabled={isLoading} className={ACTION_CONTROL_CLASS}
                      onClick={() => handleRetryPodcastTurn(message)}>
                      {t("assistant.actions.retry")}
                    </button>
                  </div>
                )}

              {message.generationFailure && <div className="flex flex-wrap gap-1">
                <button type="button" disabled={isLoading} className={ACTION_CONTROL_CLASS} onClick={() => handleRetryMessage(message)}>{t("assistant.actions.retry")}</button>
                <button type="button" className={ACTION_CONTROL_CLASS} onClick={handleOpenSettingsToAI}>{t("qaWorkspace.configure")}</button>
              </div>}

              {message.quiz && message.action && <QuizControls quiz={message.quiz} retired={Boolean(message.quiz.retired || message.action.target.owner !== actionOwner)} busy={isLoading}
                onReveal={part => setMessages(prev => prev.map(m => m.id === message.id && m.quiz ? { ...m, quiz: { ...m.quiz, [part === 'hint' ? 'hintRevealed' : 'answerRevealed']: true } } : m))}
                onNext={() => { const action = message.action!; const parameters = { ...action.parameters, excludedQuestions: [...new Set([...(action.parameters.excludedQuestions ?? []), ...messages.filter(m => m.quiz && m.action?.target.key === action.target.key).map(m => m.quiz!.question)])] }; runContextAction('quiz', action.target, parameters, captureAction('quiz', action.target, action.scope, parameters)); }}
                onRestart={() => actionResolution.target && runContextAction('quiz', actionResolution.target)} />}
              {message.actionError && message.action && <div className="flex flex-wrap gap-1">
                <button type="button" disabled={isLoading} className={ACTION_CONTROL_CLASS} onClick={() => handleRetryMessage(message)}>{t('assistant.actions.retry')}</button>
                {message.action.target.owner !== actionOwner && actionResolution.target && <button type="button" disabled={isLoading} className={ACTION_CONTROL_CLASS} onClick={() => message.action!.actionId === "translate" ? openActionMenu() : runContextAction(message.action!.actionId, actionResolution.target!)}>{t('assistant.actions.runCurrent')}</button>}
              </div>}

              {/* Learning Agent review artifact — rendered outside legacy tool
                  execution; it can never enter parseToolCalls/MCP dispatch. */}
              {message.agentRun && (
                <div className="mt-2 w-full max-w-[95%]">
                  <LearningAgentProposals
                    run={{
                      ...message.agentRun,
                      revokedSourceIds: agentRevokedSourceIds,
                    }}
                    onArtifactChange={(artifact) => setAgentDraft(artifact)}
                  />
                </div>
              )}

              {/* Message Actions - only visible on assistant answers when there is text content */}
              {message.role === "assistant" && hasTextContent && (
                <div className="flex items-center gap-0.5 mt-1 opacity-100 transition-opacity motion-reduce:transition-none">
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(message)}
                    className="p-1.5 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                    aria-label={t("assistant.copyToClipboard")}
                    title={t("assistant.copyToClipboard")}
                  >
                    {copiedMessageId === message.id ? (
                      <Check className="w-3 h-3 text-green-500" weight="bold" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateFlashcardsFromMessage(message)}
                    disabled={
                      !canCreateFlashcardsFromMessage(message)
                      || isLoading
                      || flashcardGeneratingMessageId === message.id
                    }
                    hidden={Boolean(message.agentRun || message.quiz)}
                    className="inline-flex items-center gap-1 px-1.5 py-1 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded disabled:opacity-40 disabled:pointer-events-none"
                    aria-label={t(ASSISTANT_MESSAGE_FLASHCARD_DISPLAY_KEY)}
                    title={
                      canCreateFlashcardsFromMessage(message)
                        ? t(ASSISTANT_MESSAGE_FLASHCARD_DISPLAY_KEY)
                        : t(ASSISTANT_MESSAGE_FLASHCARD_UNAVAILABLE_KEY)
                    }
                  >
                    {flashcardGeneratingMessageId === message.id ? (
                      <CircleNotch className="w-3.5 h-3.5 animate-spin text-purple-500" />
                    ) : (
                      <Brain className="w-3.5 h-3.5 text-purple-500" weight="duotone" />
                    )}
                    <span className="text-[11px] font-medium leading-none">{translateRecentFeature("i18nAudit.ui.flashcards.f05635b6")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShareMessage(message)}
                    className="p-1.5 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                    aria-label={t("assistant.shareExport")}
                    title={t("assistant.shareExport")}
                  >
                    <ShareNetwork className="w-3 h-3" />
                  </button>
                </div>
              )}

              {/* Tool Calls */}
              {message.toolCalls && message.toolCalls.length > 0 && (() => {
                const artifacts = toolCallsToFlashcardArtifacts(message.id, message.toolCalls, {
                  source: message.sourceContext,
                  timestamp: message.timestamp,
                });
                const genericTools = nonFlashcardToolCalls(message.toolCalls);
                const deckName = getFlashcardArtifactDeckName(artifacts)
                  ?? (artifacts.length > 0 ? getDocumentDeckName(assistantDocumentTitle) : undefined);
                const existingDeck = deckName
                  ? studyDecks.find((deck) => deck.name.trim().toLowerCase() === deckName.trim().toLowerCase())
                  : undefined;
                return (
                <>
                  <ChatFlashcardCollection
                    artifacts={artifacts}
                    onOpen={openChatCard}
                    onRetry={(artifact) => void retryChatCard(message.id, artifact)}
                    onCopy={copyChatCards}
                    deckAction={deckName ? {
                      name: deckName,
                      exists: Boolean(existingDeck),
                      onCreate: () => createChatDeck(deckName),
                      onOpen: () => openChatDeck(deckName),
                    } : undefined}
                  />
                  {genericTools.length > 0 && <div className="mt-2 space-y-1">
                  {genericTools.map((tool, idx) => (
                    <div
                      key={idx}
                      className={`text-xs px-2 py-1 rounded flex items-center gap-2 ${tool.status === "success"
                        ? "bg-emerald-500/15 text-emerald-500"
                        : tool.status === "error"
                          ? "bg-red-500/15 text-red-500"
                          : "bg-amber-500/15 text-amber-500"
                        }`}
                    >
                      <Code className="w-3 h-3" />
                      <span className="font-medium">{tool.name}</span>
                      <span className="opacity-75">
                        {JSON.stringify(tool.parameters)}
                      </span>
                      {tool.status === "pending" && (
                        <CircleNotch className="w-3 h-3 animate-spin" />
                      )}
                    </div>
                  ))}
                </div>}
                </>
                );
              })()}
            </div>
            );
          })
        )}
        {isLoading && (
          <div data-pending-reply className="flex max-w-[85%] min-w-0 flex-col gap-2 self-start text-sm">
            <div className="flex min-h-10 items-center gap-2 text-xs text-muted-foreground" role="status" aria-live="polite" aria-atomic="true">
              <CircleNotch className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              <span>{t(CHAT_STATUS_KEYS[pendingReply?.stage ?? "preparing"])}</span>
              {isPodcastSession && getPodcastEpisodeAttempt(sessionKey) ? (
                <button type="button" aria-label={t("assistant.chatStatus.stopResponse")} className={ACTION_CONTROL_CLASS} onClick={stopPodcastTurn}>
                  {t("common.stop")}
                </button>
              ) : chatAbortRef.current ? (
                <button type="button" aria-label={t("common.stop")} className={ACTION_CONTROL_CLASS} onClick={stopAssistantTurn}>
                  {t("common.stop")}
                </button>
              ) : null}
            </div>
            {pendingReply?.conversationKey === `${activeConversationKeyRef.current}:${requestEpochRef.current}` && pendingReply.text && (
              <div className="max-w-full rounded-xl bg-muted px-3 py-2 text-foreground">
                <AssistantResponseContent content={pendingReply.text} className="text-sm" />
              </div>
            )}
          </div>
        )}
      </div>

      {conversationScroll.showLatest && !mobileModelPickerOpen && !mobileHistoryOpen && (
        <div className="flex justify-center px-3 pb-2">
          <button type="button" onClick={conversationScroll.showNewest} className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {t("assistant.scroll.latest")}
          </button>
        </div>
      )}

      {/* Add menu — an in-flow row above the composer so it can never be clipped. */}
      {mobilePresentation && (
        <MobileComposerMenu
          open={isComposerMenuOpen && !mobileModelPickerOpen && !mobileHistoryOpen}
          anchorRef={composerAddRef}
          actions={composerMode === 'chat' ? renderActionMenu : undefined}
          actionsMatch={composerMode === 'chat' ? query => contextActionsMatch(query, t) : undefined}
          startAtActions={menuStartsAtActions}
          sourceTitle={assistantDocumentTitle}
          onClose={closeActionsMenu}
          onInsert={(command) => { setInput(command); textareaRef.current?.focus(); }}
          onAttach={() => fileInputRef.current?.click()}
          onNewConversation={handleClearChat}
          onOpenHistory={openMobileHistory}
          onShare={messages.length > 0 ? handleShareConversation : undefined}
        />
      )}

            {!mobilePresentation && actionsMenuOpen && <div ref={desktopActionsRef} role="dialog" aria-label={t('assistant.actions.title')} className="absolute left-2 right-2 z-[var(--md-z-menu)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface-container-high p-1 shadow-lg">
              {renderActionMenu('')}
              <div className="border-t border-border pt-1">{ASSISTANT_SLASH_COMMANDS.map(command => <button type="button" key={command.command} className={`${ACTION_CONTROL_CLASS} block w-full text-start`} onClick={() => { setInput(command.command); setActionsMenuOpen(false); textareaRef.current?.focus(); }}>{command.command} · {t(command.descriptionKey)}</button>)}</div>
            </div>}

      {/* Input Area */}
      <div data-paper-surface="inset" data-assistant-composer className={`min-h-0 max-h-[65%] flex-shrink-0 overflow-y-auto p-3 border-t border-border bg-card relative ${mobileModelPickerOpen || mobileHistoryOpen ? "hidden" : ""}`}>
        <div className="flex flex-col gap-2">
          {/* Image Preview Strip */}
          {attachedImages.length > 0 && !(isMobilePresentation && isComposerMenuOpen) && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {attachedImages.map((img) => (
                <div
                  key={img.id}
                  className="relative flex-shrink-0 group/thumb rounded-md overflow-hidden border border-border"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.fileName || t("i18nAudit.ui.attached-image.58fa6567")}
                    className="w-16 h-16 object-cover"
                  />
                  <button
                    onClick={() => removeImage(img.id)}
                    className="absolute top-0 right-0 bg-black/60 text-white rounded-bl-md p-0.5 opacity-0 group-hover/thumb:opacity-100 transition-opacity"
                    title={translateRecentFeature("i18nAudit.ui.remove-image.94d5087c")}
                  >
                    <X className="w-3 h-3" />
                  </button>
                  {(img.fileName || img.fileSize) && (
                    <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[9px] px-1 truncate">
                      {img.fileName || `${((img.fileSize ?? 0) / 1024).toFixed(0)}KB`}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {composerQuote && !(isMobilePresentation && isComposerMenuOpen) && (
            <div
              data-testid="selection-context-chip"
              className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs"
            >
              <Quotes className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-foreground">
                  {replyQuote
                    ? t("i18nAudit.ui.assistant.26065da4")
                    : composerQuote.documentTitle ?? t("i18nAudit.ui.selected-text.a75ca28e")}
                  {composerQuote.locator ? ` • ${composerQuote.locator}` : ""}
                </div>
                <div className="line-clamp-2 text-muted-foreground">
                  {composerQuote.excerpt.replace(/\s+/g, " ").slice(0, 160)}
                  {composerQuote.excerpt.length > 160 ? "…" : ""}
                </div>
              </div>
              <button
                data-testid="selection-context-clear"
                onClick={replyQuote ? () => setPinnedReply(null) : clearPinnedSelection}
                className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                title={translateRecentFeature("i18nAudit.ui.clear-selection-context.ad8b83e6")}
                aria-label={translateRecentFeature("i18nAudit.ui.clear-selection-context.ad8b83e6")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Selected section cards - collapsed by default, expandable to read */}
          {selectedSectionNodes.length > 0 && !(isMobilePresentation && isComposerMenuOpen) && (
            <div className="flex flex-wrap gap-1.5">
              {selectedSectionNodes.map((node) => {
                const latestNode = assistantSectionFlat.find((n) => n.id === node.id) || node;
                return (
                  <SectionMentionCard
                    key={node.id}
                    node={latestNode}
                    onRemove={handleRemoveAssistantSection}
                  />
                );
              })}
            </div>
          )}

          {composerMode === "chat" && !(isMobilePresentation && isComposerMenuOpen) && (
            <AssistantScopeSelector
              value={scope}
              onChange={setScope}
              disabled={isLoading}
              variant={isMobilePresentation ? "inline" : "menu"}
              open={isSourceMenuOpen}
              onOpenChange={(open) => {
                setIsSourceMenuOpen(open);
                if (open) {
                  setIsModelDropdownOpen(false);
                  setActionsMenuOpen(false);
                  setIsComposerMenuOpen(false);
                  if (mobileSheet?.detent === "partial") mobileSheet.onToggleDetent();
                }
              }}
            />
          )}

          {/* Learning Agent scope chips + example intents (mode only) */}
          {composerMode === "agent" && (
            <div data-learning-agent-composer className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-foreground">
                  {t("assistant.agent.sourcesTitle")}
                </p>
                <div className="flex items-center gap-1.5">
                  {collectAgentDocuments().length > 0 && (
                    <button
                      type="button"
                      className="md-state rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] text-primary hover:bg-primary/20"
                      onClick={() => {
                        const docs = collectAgentDocuments();
                        void requestDestinationAction({
                          destination: "study-plans",
                          action: "create",
                          prefill: {
                            documentIds: docs.map((d) => d.id),
                          },
                        });
                      }}
                      title={translateRecentFeature("i18nAudit.ui.create-study-plan-from-this-.a18866a4")}
                    >
                      <GraduationCap className="inline w-3 h-3 mr-1" />
                      {translateRecentFeature("i18nAudit.ui.plan.61a530d1")}</button>
                  )}
                  <button
                    type="button"
                    className="md-state rounded-full border border-border bg-background px-2 py-0.5 text-[11px] text-foreground"
                    aria-haspopup="dialog"
                    aria-expanded={isAgentSourcePickerOpen}
                    onClick={() => setIsAgentSourcePickerOpen(true)}
                    disabled={isLoading}
                  >
                    + {t("assistant.agent.addSource")}
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {collectAgentDocuments().map((document) => (
                  <span
                    key={document.id}
                    data-agent-source-chip={document.id}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-background px-2 py-0.5 text-[11px] text-foreground"
                  >
                    <FileText className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">{document.title}</span>
                    <button
                      type="button"
                      aria-label={t("assistant.agent.removeSource", { title: document.title })}
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setAgentSourceDocs((prev) =>
                          prev.filter((candidate) => candidate.id !== document.id)
                        );
                        // Revoke this source for existing frozen drafts too;
                        // approval stays blocked until a new run revalidates it.
                        setAgentRevokedSourceIds((prev) =>
                          prev.includes(document.id) ? prev : [...prev, document.id]
                        );
                      }}
                      disabled={isLoading}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
                {collectAgentDocuments().length === 0 && (
                  <span className="text-[11px] text-muted-foreground">
                    {t("assistant.agent.needSource")}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ["section", t("assistant.agent.example.section")],
                    ["document", t("assistant.agent.example.document")],
                    ["library", t("assistant.agent.example.library")],
                    ["library", t("assistant.agent.example.related")],
                    ["papers", t("assistant.agent.example.papers")],
                  ] as Array<[LearningAgentScopeKind, string]>
                ).map(([scopeKind, label]) => (
                  <button
                    key={`${scopeKind}:${label}`}
                    type="button"
                    data-agent-example={scopeKind}
                    className="rounded-full bg-background/70 px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setAgentScope(scopeKind);
                      setInput(label);
                      textareaRef.current?.focus();
                    }}
                    disabled={isLoading}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {agentUnavailableReason && (
                <div className="flex items-center gap-2" role="status">
                  <p className="flex-1 text-[11px] text-amber-700 dark:text-amber-300">
                    {t("assistant.mode.unavailable", { reason: agentUnavailableReason })}
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenSettingsToAI}
                    className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11px] text-foreground"
                  >
                    {t("assistant.mode.setup")}
                  </button>
                </div>
              )}
              {agentDraft && (
                <p className="text-[10px] text-muted-foreground">
                  {t("assistant.agent.draftRestoredHint")}
                </p>
              )}
            </div>
          )}

          {composerMode === "agent" && agentProgress && (
            <div
              data-agent-progress
              role="status"
              className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            >
              <CircleNotch className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">
                  {t("assistant.agent.progress", { turn: agentProgress.turn })}
                  {" · "}
                  {t("assistant.agent.proposals", { count: agentProgress.proposals })}
                </p>
                {agentProgress.lastTool && (
                  <p className="truncate text-[11px] text-muted-foreground">
                    {t("assistant.agent.tool", { tool: agentProgress.lastTool })}
                  </p>
                )}
              </div>
              <button
                type="button"
                data-agent-stop
                onClick={stopLearningAgent}
                className="md-state shrink-0 rounded-full border border-border px-3 py-1 text-[11px] font-medium text-foreground"
              >
                {t("assistant.agent.stop")}
              </button>
            </div>
          )}

          {agentNotice && (
            <div
              data-agent-notice
              role="status"
              className="flex items-start gap-2 rounded-lg border border-border bg-muted/50 px-2.5 py-1.5 text-[11px] text-foreground"
            >
              <span className="flex-1">{agentNotice}</span>
              {agentCloudRetry && !isLoading && (
                <button
                  type="button"
                  onClick={() => void retryLearningAgentOnCloud()}
                  className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-primary-foreground"
                >
                  {t("assistant.agent.retryCloud")}
                </button>
              )}
              <button
                type="button"
                aria-label={t("common.dismiss")}
                onClick={() => setAgentNotice(null)}
                className="shrink-0 rounded p-0.5 text-muted-foreground"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          )}

          {isAgentSourcePickerOpen && (
            <AgentSourcePicker
              excludeDocumentId={context?.documentId}
              attachedIds={agentSourceDocs.map((document) => document.id)}
              onToggle={handleToggleAgentSourceDocument}
              onClose={() => setIsAgentSourcePickerOpen(false)}
            />
          )}

          {/* Available Tools Hint (desktop; the mobile add menu owns this discovery) */}
          {!mobilePresentation && <div className="text-xs text-muted-foreground flex items-center gap-1">
            <Sparkle className="w-3 h-3" />
            <span>{translateRecentFeature("i18nAudit.ui.type-tools-to-see-available-.a2e087e4")}</span>
          </div>}

          {/* Section picker: portaled above the textarea, outside the scrolling composer */}
          {showSectionPopup && (
            <SectionMentionPopup
              rows={sectionPicker.rows}
              query={sectionQuery}
              activeIndex={sectionPicker.activeIndex}
              onSelect={handleSelectAssistantSection}
              onToggleExpand={sectionPicker.toggleExpanded}
              onClearQuery={handleClearAssistantSectionQuery}
              open={showSectionPopup}
              anchorRef={textareaRef}
              hostRef={panelRef}
              documentTitle={assistantDocumentTitle}
              topLevelCount={assistantSectionTree.length}
              totalSectionCount={assistantSectionFlat.length}
              maxHeight={260}
              isLoading={
                context?.type === "document" &&
                sectionTextLoading &&
                assistantSectionFlat.length === 0
              }
              unavailableReason={
                context?.type !== "document"
                  ? t("sectionMention.noDocumentTargeted")
                  : context?.extractId
                    ? t("sectionMention.extractUnavailable")
                    : null
              }
            />
          )}

          {showActionStrip && <div className="relative min-w-0">
            <ContextActionStrip {...actionProps} moreRef={actionMoreRef} onMore={openActionMenu} expanded={mobilePresentation ? isComposerMenuOpen : actionsMenuOpen} />

          </div>}

          {/* Text Input — one bar on phones, the stacked desktop composer elsewhere. */}
          <div
            data-assistant-composer-input
            ref={inputContainerRef}
            className={mobilePresentation
              ? `relative ${isSourceMenuOpen ? "hidden" : "flex"} flex-wrap items-end gap-1 rounded-2xl border border-border bg-background px-1.5 py-1 transition-colors ${isDragOver ? "border-2 border-dashed border-primary bg-primary/5" : ""}`
              : `flex gap-2 rounded-lg transition-colors ${isDragOver ? "border-2 border-dashed border-primary bg-primary/5" : ""}`}
            onMouseEnter={() => setIsInputHovered(true)}
            onMouseLeave={() => setIsInputHovered(false)}
          >
            {mobilePresentation && (
              <button
                ref={composerAddRef}
                type="button"
                data-assistant-composer-add
                aria-label={t("assistant.composer.addMenu")}
                aria-expanded={isComposerMenuOpen}
                aria-haspopup="dialog"
                className="md-state flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-foreground/80"
                onClick={() => { setMenuStartsAtActions(false); setIsSourceMenuOpen(false); setIsModelDropdownOpen(false); setIsComposerMenuOpen((open) => !open); }}
              >
                <Plus size={22} aria-hidden="true" />
              </button>
            )}
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={() => { setIsInputFocused(true); setSectionsArmed(true); }}
              onBlur={() => { setIsInputFocused(false); flushDraftSave(); }}
              placeholder={
                composerMode === "agent"
                  ? t("assistant.agent.placeholder")
                  : attachedImages.length > 0
                    ? translateRecentFeature("i18nAudit.ui.ask-about-the-attached-image.4098afb7")
                    : translateRecentFeature("i18nAudit.ui.ask-about-your-document-or-t.639bda2d")
              }
              className={mobilePresentation
                ? "max-h-40 min-h-11 min-w-0 flex-1 [@container(max-width:24rem)]:basis-full [@container(max-width:24rem)]:order-first resize-none bg-transparent px-1 py-2.5 text-foreground text-sm focus:outline-none"
                : "flex-1 px-3 py-2 bg-background border border-border rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-primary text-foreground text-sm"}
              rows={mobilePresentation ? 1 : 2}
              disabled={isLoading}
            />
            {mobilePresentation ? (
              <>
                <ComposerDictationButton dictation={dictation} className="min-h-11 min-w-11 shrink-0" />
                {(input.trim().length > 0 || attachedImages.length > 0 || isLoading) && (
                  <button
                    type="button"
                    onClick={isLoading ? stopAssistantTurn : handleSendMessage}
                    disabled={isLoading ? false : !canSend}
                    aria-label={isLoading ? t("common.stop") : translateRecentFeature("i18nAudit.ui.send-message.8345772a")}
                    className="md-state flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
                  >
                    {isLoading ? (
                      <Square className="w-4 h-4" weight="fill" aria-hidden="true" />
                    ) : (
                      <PaperPlaneTilt className="w-5 h-5" aria-hidden="true" />
                    )}
                  </button>
                )}
              </>
            ) : (
              <div className="flex flex-col gap-1">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoading || attachedImages.length >= MAX_ATTACHED_IMAGES}
                  className="px-2 py-1 bg-muted text-muted-foreground rounded-lg hover:bg-muted/80 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  title={attachedImages.length >= MAX_ATTACHED_IMAGES ? t("i18nAudit.ui.maximum-var0-images.4b4b3100", {var0: MAX_ATTACHED_IMAGES}) : translateRecentFeature("i18nAudit.ui.attach-image.1589a3b7")}
                >
                  <Images className="w-4 h-4" />
                </button>
                <button
                  onClick={isLoading ? stopAssistantTurn : handleSendMessage}
                  disabled={isLoading ? false : !canSend}
                  aria-label={isLoading ? t("common.stop") : translateRecentFeature("i18nAudit.ui.send-message.8345772a")}
                  data-agent-send
                  className="px-2 py-1 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                >
                  {isLoading ? (
                    <Square className="w-3.5 h-3.5" weight="fill" />
                  ) : (
                    <PaperPlaneTilt className="w-4 h-4" />
                  )}
                </button>
              </div>
            )}
          </div>

          {mobilePresentation && dictationNotice && (
            <div
              data-assistant-dictation-status
              role="alert"
              className="absolute inset-x-3 bottom-full mb-1 flex items-center gap-2 rounded-lg border border-border bg-surface-container-high px-3 py-2 text-xs text-foreground"
            >
              <span className="flex-1">{dictationNotice}</span>
              <button type="button" onClick={() => setDictationNotice(null)} aria-label={t("common.dismiss")} className="md-state rounded-full p-1">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              for (const file of files) {
                if (file.type.startsWith("image/")) {
                  attachImage(file);
                }
              }
              // Reset input so same file can be picked again
              e.target.value = "";
            }}
          />


        </div>
      </div>

      {/* Share Dialog */}
      <ShareMessageDialog
        isOpen={isShareDialogOpen}
        onClose={() => setIsShareDialogOpen(false)}
        messages={getConversationMessages()}
        singleMessage={shareMessage ? {
          role: shareMessage.role,
          content: shareMessage.content,
          timestamp: shareMessage.timestamp,
        } : undefined}
        contextInfo={context ? getContextMessage(context) : undefined}
        documentTitle={context?.metadata?.title ||
          (context?.type === "document" ? "Document Discussion" :
            context?.type === "web" ? "Web Page Discussion" :
              "AI Conversation")}
      />

      <ContextMenu
        menuId="assistant-panel-context-menu"
        items={assistantContextMenu.items}
        visible={assistantContextMenu.visible}
        position={assistantContextMenu.position}
        onClose={assistantContextMenu.hideMenu}
        preserveSelection
      />

      {/* Resize Handle - positioned based on panel position */}
      {!fillContainer && (
        <div
          onMouseDown={handleResizeStart}
          onKeyDown={handleResizeKeyDown}
          role="separator"
          aria-label={translateRecentFeature("i18nAudit.ui.resize-assistant-panel.55c31489")}
          aria-orientation="vertical"
          aria-valuemin={ASSISTANT_MIN_WIDTH}
          aria-valuemax={ASSISTANT_MAX_WIDTH}
          aria-valuenow={width}
          tabIndex={0}
          className={`absolute top-0 bottom-0 z-10 w-1 cursor-ew-resize hover:bg-primary/20 focus-visible:bg-primary/30 focus-visible:outline-none transition-colors group ${position === "right" ? "left-0" : "right-0"
            }`}
        >
          <div className={`absolute top-1/2 -translate-y-1/2 w-1 h-8 bg-border group-hover:bg-primary/50 rounded ${position === "right" ? "left-0" : "right-0"
            }`} />
        </div>
      )}
    </div>
  );
}
