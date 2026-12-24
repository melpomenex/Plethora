import { getActiveConversationCloudConfig, isUsableConversationConfig } from "../../lib/ai/providers/cloudProvider";
import { isSubscriptionProvider, providerAllowsKeylessAccess, providerRequiresApiKey, type ConfiguredLLMProvider } from "../../utils/llmProviderUtils";
import { AssistantModelPicker, type AssistantProviderOption, type AssistantProviderStatus } from "../assistant/AssistantModelPicker";
import type { AssistantProviderId } from "../../utils/assistantProvider";
import { libraryGenerationFailureMessage, libraryGenerationFailureContext } from "../../lib/ai/libraryGenerationFailure";
import { PinnedCloudProvider } from "../../lib/ai/providers/cloudProvider";
import { allowsChatCardCreation } from "../../lib/ai/assistant/toolCallParser";
import { scopedBodyTokenBudget } from "../../utils/scopedContextBudget";
import { resolveRequestPolicy } from "../../api/llm/policy";
import { freezeAssistantSource, type FrozenAssistantSource } from "../../lib/ai/assistant/sourceEnvelope";
import { AssistantScopeSelector } from "../assistant/AssistantScopeSelector";
import { runAssistantTurn } from "../../lib/ai/assistant/orchestrator";
import { runConfiguredAssistantTurn } from "../../lib/ai/assistant/configuredTurn";
import { parseAssistantToolCalls, normalizeAssistantToolParameters } from "../../lib/ai/assistant/toolCallParser";
import type { AssistantScope } from "../../lib/ai/assistant/scopes";
import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { useMobileShell } from "../../hooks/useMobileShell";
import { useDocumentStore, useLLMProvidersStore, useSettingsStore, useDocumentQAStore, useReviewStore, useStudyDeckStore, useTabsStore, type QAMessage, type QAToolCall } from "../../stores";
import type { LLMMessage } from "../../api/llm";
import { getDocument, extractDocumentText } from "../../api/documents";
import { getExtracts, patchDocumentExtractCount } from "../../api/extracts";
import { callAppMCPTool, getAppMCPTools } from "../../api/mcp";
import { copyToClipboard, getIntegrationSettings, notebooklmGetSettings } from "../../api/integrations";
import {
  buildClozeFromSelection,
  buildQaFromSelection,
  createArtifactDraft,
  createSelectionRange,
  loadOrCreateResearchSession,
  orchestrateNotebooklmResearch,
  saveResearchDraft,
  upsertArtifactDraft,
  type DocumentResearchSession,
  type NotebookLMResearchError,
  type ResearchArtifactDraft,
} from "../../features/documentQa/notebooklmResearch";
import { createDocumentQaRequestContent, loadDocumentQaText, resolveScopedSectionContext } from "../../features/documentQa/sectionContextRequest";
import { isVideoDocumentFileType, truncateLegacyQaContext } from "../../features/documentQa/legacyContextWindow";
import {
  BookOpen,
  Check,
  CircleNotch,
  Copy,
  Flask,
  FloppyDisk,
  Gear,
  Globe,
  Lightning,
  List,
  PaperPlaneTilt,
  Square,
  DotsThree,
  WarningCircle,
  Plus,
  Sparkle,
  TextT,
  Trash,
  X,
  Code,
  Waves,
} from "@phosphor-icons/react";
import { AssistantResponseContent } from "../common/AssistantResponseContent";
import { getAssistantAnswer, parseAssistantThinking } from "../../utils/assistantThinking";
import { detectChapterReference, buildChapterQAContext, getChapterTitles, type ChapterReference } from "../../utils/chapterUtils";
import { useI18n } from "../../lib/i18n";
import { invokeCommand } from "../../lib/tauri";
import { useDocumentSections } from "../../hooks/useDocumentSections";
import { SectionMentionPopup } from "../common/SectionMentionPopup";
import { useSectionPicker } from "../common/sectionPickerModel";
import { SectionMentionCard } from "../common/SectionMentionCard";
import {
  buildDocumentSections,
  describeSectionDiagnostic,
  normalizeSectionTitleForMatch,
  resolvePromptSectionMentions,
  resolveMixedSectionFocusedContext,
  type FocusedSectionContextResult,
  type SectionNode,
} from "../../utils/sectionIndex";
import { ChatFlashcardCollection } from "../assistant/ChatFlashcardCollection";
import {
  withCardCandidateIdentities,
  mergeBatchCandidateResult,
  summarizeBatchCardResults,
  extractPersistedCardId,
  safeCardCreationError,
  getFlashcardArtifactDeckName,
  nonFlashcardToolCalls,
  toolCallsToFlashcardArtifacts,
  type ChatFlashcardArtifact,
} from "../../features/assistant/chatFlashcardArtifacts";
import { DocumentQASources, sourcesCopyText } from "./DocumentQASources";
import { ReviewTab, createCanonicalTab } from "./TabRegistry";
import { useToast } from "../common/Toast";
import { useDocumentOutlineStore } from "../../stores/documentOutlineStore";
import { loadAudiobookSectionCatalog } from "../../features/documentQa/audiobookSectionCatalog";
import { type DocumentQaSession, normalizeQaDraft } from "./documentQaSessions";
import { useDocumentQaWorkspace } from "./useDocumentQaWorkspace";
import { DocumentQaHistory, DocumentQaSourcePicker } from "./DocumentQaWorkspaceControls";
import { useIsActiveTab, usePaneId } from "../common/Tabs/TabContent";
import { useCollectionStore } from "../../stores/collectionStore";
import { Button } from "../md3/Button";
import { Dialog } from "../md3/Dialog";
import { useAiAvailability } from "../../lib/ai/useAiAvailability";
import { eligibleQaSources, askQaKnowledge } from "../../features/documentQa/workspaceGrounding";
import "./documentQaWorkspace.css";
import {
  buildTwentyRulesSystemPrompt,
  getTwentyRulesReminderMarkdown,
  isTwentyRulesCommand,
  stripTwentyRulesCommand,
} from "../../lib/ai/knowledgeFormulation";

// Re-export types with simpler names for local use
type Message = QAMessage;
type ToolCall = QAToolCall;

interface DocumentMention {
  id: string;
  title: string;
  index: number; // Position in the input text
}

// Mention token format in input: @{documentId}
const MENTION_REGEX = /@{([^}]+)}/g;
const SECTION_REGEX = /#{([^}]+)}/g;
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

export function DocumentQATab() {
  // Use store for persistent state
  const {
    messages,
    isProcessing,
    addMessage,
    updateMessage,
    setMessages,
    clearMessages,
    setIsProcessing,
    updateToolCall,
  } = useDocumentQAStore();

  // Local UI state (doesn't need persistence)
  const [assistantScope, setAssistantScope] = useState<AssistantScope>("library");
  const [suggestSwitchToChat, setSuggestSwitchToChat] = useState(false);
  const [input, setInput] = useState("");
  const [rawInput, setRawInput] = useState(""); // Input with mention tokens
  const [mentions, setMentions] = useState<DocumentMention[]>([]);
  const [showMentionPopup, setShowMentionPopup] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionCursorIndex, setMentionCursorIndex] = useState(0);
  const [workspaceError, setProviderError] = useState<string | null>(null);
  const [contextPassage, setContextPassage] = useState<string | undefined>();
  const [sourcePickerOpen, setSourcePickerOpen] = useState(false);
  const [summaryAfterPick, setSummaryAfterPick] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [pendingReply, setPendingReply] = useState<{ text: string; stage: "preparing" | "sources" | "model" | "tools" | "validation" }>();
  const qaAbortRef = useRef<AbortController | null>(null);
  const qaAttemptRef = useRef(0);
  const cardRetriesRef = useRef(new Set<string>());
  const [retryTurnId, setRetryTurnId] = useState<string | null>(null);
  const restoreRetryRef = useRef<(() => void) | null>(null);
  const restoredTargetRef = useRef<string | null>(null);
  const [detectedChapter, setDetectedChapter] = useState<{ number: number; title?: string } | null>(null);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string>("");
  const [notebookResearchEnabled, setNotebookResearchEnabled] = useState(false);
  const [researchQuery, setResearchQuery] = useState("");
  const [researchStatus, setResearchStatus] = useState<"idle" | "loading" | "error" | "success">("idle");
  const [researchError, setResearchError] = useState<string | null>(null);
  const [researchSession, setResearchSession] = useState<DocumentResearchSession | null>(null);
  const [activeNotebookId, setActiveNotebookId] = useState<string | undefined>(undefined);
  const [researchDraft, setResearchDraft] = useState("");
  const [selectedRange, setSelectedRange] = useState<{ start: number; end: number; text: string } | null>(null);
  const [artifactDraft, setArtifactDraft] = useState<ResearchArtifactDraft | null>(null);
  const [isSavingArtifact, setIsSavingArtifact] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [researchDocumentId, setResearchDocumentId] = useState<string>("");
  const showLegacyNotebookResearch = false;

  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [inputDraft, setInputDraft] = useState("");

  // Section autocomplete state - new hierarchical model
  const [showSectionPopup, setShowSectionPopup] = useState(false);
  const [sectionQuery, setSectionQuery] = useState("");
  const [selectedSections, setSelectedSections] = useState<SectionNode[]>([]);
  const [fullContent, setFullContent] = useState("");
  const [fullContentLoading, setFullContentLoading] = useState(false);
  const [mediaCatalogLoad, setMediaCatalogLoad] = useState<{
    documentId?: string;
    status: "idle" | "loading" | "ready";
  }>({ status: "idle" });
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [isModelPickerOpen, setIsModelPickerOpen] = useState(false);
  const modelPickerTriggerRef = useRef<HTMLButtonElement>(null);
  const modelPickerMenuRef = useRef<HTMLDivElement>(null);
  const [modelPickerPosition, setModelPickerPosition] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    maxHeight: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!isModelPickerOpen) {
      setModelPickerPosition(null);
      return;
    }
    const updatePosition = () => {
      const trigger = modelPickerTriggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const gutter = 8;
      const gap = 8;
      const menuWidth = Math.min(288, window.innerWidth * 0.9);
      const left = Math.max(gutter, Math.min(rect.left, window.innerWidth - menuWidth - gutter));
      const spaceAbove = rect.top - gutter - gap;
      const spaceBelow = window.innerHeight - rect.bottom - gutter - gap;
      if (spaceAbove >= 160 || spaceAbove >= spaceBelow) {
        setModelPickerPosition({
          bottom: Math.max(gutter, window.innerHeight - rect.top + gap),
          left,
          maxHeight: Math.max(120, spaceAbove),
        });
      } else {
        setModelPickerPosition({
          top: Math.max(gutter, rect.bottom + gap),
          left,
          maxHeight: Math.max(120, spaceBelow),
        });
      }
    };
    updatePosition();
    const handleScroll = (event: Event) => {
      if (modelPickerMenuRef.current?.contains(event.target as Node)) return;
      updatePosition();
    };
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [isModelPickerOpen]);

  const isMobile = useMobileShell();
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const isActiveTab = useIsActiveTab();
  const paneId = usePaneId();
  const navigationPaneId = useTabsStore((state) => state.navigationPaneId);
  const workspaceIsActive = isActiveTab && (!paneId || !navigationPaneId || paneId === navigationPaneId);
  const activeCollectionId = useCollectionStore((state) => state.activeCollectionId);
  const collectionName = useCollectionStore((state) => state.collections.find((collection) => collection.id === state.activeCollectionId)?.name);
  const aiAvailability = useAiAvailability("prompt", "interactive");

  const targetDocId = useMemo(() => {
    return mentions.length > 0 ? mentions[0].id : selectedDocumentId;
  }, [mentions, selectedDocumentId]);

  useEffect(() => {
    if (!targetDocId || (!showSectionPopup && !rawInput.includes("#{") && !detectChapterReference(rawInput))) {
      setFullContent("");
      setFullContentLoading(false);
      return;
    }
    // While the target document's text loads, the section catalog is empty;
    // the popup must say "loading" instead of a false "no sections".
    setFullContentLoading(true);
    let cancelled = false;
    const settle = () => {
      if (!cancelled) setFullContentLoading(false);
    };
    getDocument(targetDocId)
      .then((fullDoc) => {
        if (fullDoc && fullDoc.content) {
          if (!cancelled) setFullContent(fullDoc.content);
          settle();
        } else {
          extractDocumentText(targetDocId)
            .then((res) => {
              if (!cancelled) setFullContent(res?.content || "");
              settle();
            })
            .catch(() => {
              if (!cancelled) setFullContent("");
              settle();
            });
        }
      })
      .catch(() => {
        if (!cancelled) setFullContent("");
        settle();
      });
    return () => {
      cancelled = true;
    };
  }, [targetDocId, showSectionPopup, rawInput]);

  const {
    tree: sectionTree,
    flat: sectionFlat,
    getById: getSectionById,
  } = useDocumentSections({
    documentId: targetDocId,
    content: fullContent,
    useStoreOutline: true,
  });

  useEffect(() => {
    const restoring = restoredTargetRef.current === targetDocId;
    restoredTargetRef.current = null;
    if (restoring) return;
    setSelectedSections([]);
    setRawInput((value) => value.replace(SECTION_REGEX, "").trim());
  }, [targetDocId]);

  const userQueries = useMemo(() => {
    return messages
      .filter((m) => m.role === "user")
      .map((m) => m.content)
      .reverse();
  }, [messages]);

  // Sent prompts in their raw token form (`#{id}` intact). Message contents
  // are display-formatted (labels, no tokens), so restoring history from them
  // could never recover the section chips. Newest first, like userQueries.
  const [rawQueryHistory, setRawQueryHistory] = useState<string[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const researchEditorRef = useRef<HTMLTextAreaElement>(null);
  const mentionPopupRef = useRef<HTMLDivElement>(null);
  const autosaveTimerRef = useRef<number | null>(null);

  const { documents, currentDocument } = useDocumentStore();
  const sharedMediaSections = useDocumentOutlineStore((state) =>
    targetDocId ? state.mediaSectionsByDocId.get(targetDocId) : undefined
  );
  const setSharedMediaSections = useDocumentOutlineStore((state) => state.setMediaSections);
  const studyDecks = useStudyDeckStore((state) => state.decks);
  const defaultSubscriptionModel = useLLMProvidersStore(state => state.defaultSubscription);
  const strictLocalOnly = useSettingsStore(state => state.settings.ai.strictLocalOnly);
  const toast = useToast();
  const contextWindowTokens = useSettingsStore((state) => state.settings.ai.maxTokens);
  const notebookFeatureEnabled = useSettingsStore((state) => state.settings.features.notebooklmEnabled);
  const analyticsEnabled = useSettingsStore((state) => state.settings.privacy.analyticsEnabled);
  const { t } = useI18n();
  const configuredProvidersList = useLLMProvidersStore((state) => state.providers);
  const defaultProviderId = useLLMProvidersStore((state) => state.defaultProviderId);
  const activeConversationProvider = useMemo(
    () => getActiveConversationCloudConfig({ providers: configuredProvidersList, defaultProviderId, defaultSubscription: defaultSubscriptionModel }),
    [configuredProvidersList, defaultProviderId, defaultSubscriptionModel],
  );
  const providerOptions = useMemo<AssistantProviderOption[]>(() => {
    const base: AssistantProviderOption[] = [
      { id: "openai", name: "OpenAI", icon: Lightning, color: "text-emerald-500", gradient: "from-emerald-500/15 to-teal-500/5", breathingDot: "bg-emerald-500" },
      { id: "anthropic", name: "Anthropic", icon: Sparkle, color: "text-orange-500", gradient: "from-orange-500/15 to-amber-500/5", breathingDot: "bg-orange-500" },
      { id: "gemini", name: "Gemini", icon: Sparkle, color: "text-blue-400", gradient: "from-blue-400/15 to-indigo-500/5", breathingDot: "bg-blue-400" },
      { id: "ollama", name: "Ollama", icon: Code, color: "text-cyan-500", gradient: "from-cyan-500/15 to-blue-500/5", breathingDot: "bg-cyan-500" },
      { id: "openrouter", name: "OpenRouter", icon: Gear, color: "text-primary", gradient: "", breathingDot: "bg-primary" },
      { id: "deepseek", name: "DeepSeek", icon: Waves, color: "text-blue-500", gradient: "from-blue-500/15 to-sky-500/5", breathingDot: "bg-blue-500" },
      {
        id: "custom",
        name: configuredProvidersList.find((p) => p.provider === "custom" && p.enabled)?.name || "Custom",
        icon: Gear,
        color: "text-teal-500",
        gradient: "from-teal-500/15 to-emerald-500/5",
        breathingDot: "bg-teal-500",
      },
    ];
    for (const config of configuredProvidersList) {
      if (!config.enabled || !isSubscriptionProvider(config.provider)) continue;
      if (base.some((item) => item.id === config.provider)) continue;
      const name = config.provider === "chatgpt-plan" ? "ChatGPT Plan" : config.provider === "copilot-plan" ? "GitHub Copilot" : "MiniMax Plan";
      base.push({ id: config.provider, name, icon: Sparkle, color: "text-primary", gradient: "", breathingDot: "bg-primary" });
    }
    return base;
  }, [configuredProvidersList]);
  const getProviderStatus = useCallback((providerId: AssistantProviderId): AssistantProviderStatus => {
    const config = configuredProvidersList.find((p) => p.provider === providerId);
    if (!config) return "not-configured";
    if (!config.enabled) return "disabled";
    if (providerRequiresApiKey(providerId as ConfiguredLLMProvider, config.baseUrl || "") && !config.apiKey?.trim()) return "key-missing";
    return "active";
  }, [configuredProvidersList]);
  const activePickerProvider: AssistantProviderId = activeConversationProvider?.provider ?? defaultSubscriptionModel ?? "openai";
  const activeProviderLabel = useMemo(() => {
    const option = providerOptions.find((item) => item.id === activePickerProvider);
    if (!activeConversationProvider) return t("qaWorkspace.configure");
    const model = activeConversationProvider.model?.trim();
    return model ? `${option?.name ?? activeConversationProvider.provider} · ${model}` : (option?.name ?? activeConversationProvider.provider);
  }, [activeConversationProvider, activePickerProvider, providerOptions, t]);
  const handleSelectProviderFromPicker = useCallback((providerId: AssistantProviderId) => {
    const matches = configuredProvidersList.filter((p) => p.provider === providerId);
    const usable = matches.find(isUsableConversationConfig);
    if (usable) {
      useLLMProvidersStore.setState({
        defaultProviderId: usable.id,
        defaultSubscription: isSubscriptionProvider(usable.provider) ? usable.provider : undefined,
      });
      setProviderError(null);
    } else {
      openWorkspaceSettings();
    }
    setIsModelPickerOpen(false);
  }, [configuredProvidersList]);

  const qaTurnSourceRef = useRef<FrozenAssistantSource | undefined>(undefined);
  useEffect(() => () => qaAbortRef.current?.abort(), []);
  const targetDocument = useMemo(
    () => documents.find((document) => document.id === targetDocId)
      ?? (currentDocument?.id === targetDocId ? currentDocument : undefined),
    [currentDocument, documents, targetDocId],
  );
  const isAudiobookTarget = targetDocument?.fileType === "audio"
    || targetDocument?.tags?.some((tag) => tag.toLowerCase() === "audiobook")
    || false;

  useEffect(() => {
    if (!targetDocument || !isAudiobookTarget) {
      setMediaCatalogLoad({ documentId: targetDocId || undefined, status: "ready" });
      return;
    }
    if (sharedMediaSections?.length) {
      setMediaCatalogLoad({ documentId: targetDocument.id, status: "ready" });
      return;
    }

    let cancelled = false;
    setMediaCatalogLoad({ documentId: targetDocument.id, status: "loading" });
    void loadAudiobookSectionCatalog(targetDocument)
      .then((sections) => {
        if (cancelled) return;
        if (sections.length > 0) setSharedMediaSections(targetDocument.id, sections);
        setMediaCatalogLoad({ documentId: targetDocument.id, status: "ready" });
      })
      .catch(() => {
        if (!cancelled) setMediaCatalogLoad({ documentId: targetDocument.id, status: "ready" });
      });
    return () => { cancelled = true; };
  }, [isAudiobookTarget, setSharedMediaSections, sharedMediaSections, targetDocId, targetDocument]);

  const isMediaCatalogLoading = isAudiobookTarget
    && !sharedMediaSections?.length
    && (mediaCatalogLoad.documentId !== targetDocId || mediaCatalogLoad.status === "loading");
  const pickerSectionTree = isMediaCatalogLoading ? [] : sectionTree;
  const pickerSectionFlat = isMediaCatalogLoading ? [] : sectionFlat;
  const sections = pickerSectionFlat;

  const brainstormingPrompts = useMemo(() => [
    "Summarize the key concepts from this document and explain them simply.",
    "Compare and contrast the two most important ideas in this document.",
    "Create a timeline of the most important events or arguments.",
    "List high-yield concepts that are likely to become exam questions.",
    "Brainstorm counterpoints or alternative interpretations for the main claims.",
  ], []);

  // Filter documents for mention autocomplete
  const filteredDocuments = documents.filter((doc) =>
    doc.title.toLowerCase().includes(mentionQuery.toLowerCase())
  );

  // Filter sections for autocomplete — the shared picker model owns ranking,
  // outline expansion, and the active row so display and Enter agree.
  const sectionPicker = useSectionPicker({
    tree: pickerSectionTree,
    flat: pickerSectionFlat,
    query: sectionQuery,
    open: showSectionPopup,
  });
  const activeResearchDocumentId = useMemo(() => {
    if (researchDocumentId) return researchDocumentId;
    if (mentions.length > 0) return mentions[0].id;
    return documents[0]?.id ?? "";
  }, [researchDocumentId, mentions, documents]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Seed the focus selector once on mount. The Q&A tab is a long-lived
  // singleton, so re-running on every currentDocument/documents change would
  // yank the user's explicit choice (e.g. "Whole Library (RAG)") whenever a
  // source click or any other action opens a document viewer (which updates
  // the store's currentDocument).
  useEffect(() => {
    setSelectedDocumentId((prev) => {
      if (prev) return prev;
      if (currentDocument) return currentDocument.id;
      if (documents.length > 0) return documents[0].id;
      return "";
    });
    // Intentionally mount-only: later changes must not overwrite the choice.
  }, []);

  // Detect chapter references in the query reactively
  useEffect(() => {
    const visibleQuery = rawInput.replace(MENTION_REGEX, "").replace(SECTION_REGEX, "");
    const chapterRef = detectChapterReference(visibleQuery);
    const targetDocId = mentions.length > 0 ? mentions[0].id : selectedDocumentId;
    
    if (chapterRef && targetDocId) {
      const doc = documents.find(d => d.id === targetDocId);
      if (doc?.content) {
        const titles = getChapterTitles(doc.content);
        const matchedChapter = titles.find(t => t.number === chapterRef.number);
        setDetectedChapter({ number: chapterRef.number, title: matchedChapter?.title });
      } else {
        // Content not loaded in memory; show number first
        setDetectedChapter({ number: chapterRef.number });
        
        // Asynchronously fetch document content to resolve title
        getDocument(targetDocId)
          .then((fullDoc) => {
            if (fullDoc?.content) {
              const titles = getChapterTitles(fullDoc.content);
              const matchedChapter = titles.find(t => t.number === chapterRef.number);
              setDetectedChapter((prev) => {
                if (prev && prev.number === chapterRef.number) {
                  return { number: chapterRef.number, title: matchedChapter?.title };
                }
                return prev;
              });
            }
          })
          .catch((err) => {
            console.warn("Failed to fetch full document content for chapter title:", err);
          });
      }
    } else {
      setDetectedChapter(null);
    }
  }, [rawInput, mentions, selectedDocumentId, documents]);

  useEffect(() => {
    setNotebookResearchEnabled(notebookFeatureEnabled);
  }, [notebookFeatureEnabled]);

  useEffect(() => {
    const integrationSettings = getIntegrationSettings();
    if (integrationSettings.notebooklm?.activeNotebookId) {
      setActiveNotebookId(integrationSettings.notebooklm.activeNotebookId || undefined);
    }
    if (documents.length > 0 && !researchDocumentId) {
      setResearchDocumentId(documents[0].id);
    }

    void notebooklmGetSettings()
      .then((settings) => {
        if (settings.activeNotebookId) {
          setActiveNotebookId(settings.activeNotebookId || undefined);
        }
      })
      .catch(() => {
        // Keep local fallback settings when NotebookLM settings are unavailable.
      });
  }, [documents, researchDocumentId]);

  useEffect(() => {
    if (!activeResearchDocumentId) return;
    const session = loadOrCreateResearchSession(activeResearchDocumentId, activeNotebookId);
    setResearchSession(session);
    setResearchDraft(session.draftText);
  }, [activeResearchDocumentId, activeNotebookId]);

  useEffect(() => {
    if (!researchSession) return;
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      const updated = saveResearchDraft(researchSession, researchDraft);
      setResearchSession(updated);
    }, 600);

    return () => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [researchDraft, researchSession]);

  const parseMentions = useCallback((text: string): { text: string; mentions: DocumentMention[] } => {
    const newMentions: DocumentMention[] = [];

    let match: RegExpExecArray | null;
    while ((match = MENTION_REGEX.exec(text)) !== null) {
      const documentId = match[1];
      const doc = documents.find((d) => d.id === documentId);
      newMentions.push({
        id: documentId,
        title: doc?.title ?? t("qaSources.documentUnavailable"),
        index: match.index,
      });
    }

    return { text, mentions: newMentions };
  }, [documents, t]);

  // One token→section identity for every mention surface. Ids are primary
  // (what pick-time insertion writes); exact- and normalized-title fallbacks
  // keep `#{title}` tokens from older sessions rendering and surviving
  // keystrokes instead of being silently discarded.
  const sectionForToken = useCallback((token: string): SectionNode | undefined => {
    return (
      getSectionById(token) ||
      sections.find((s) => s.id === token) ||
      sections.find((s) => s.title === token) ||
      sections.find(
        (s) => normalizeSectionTitleForMatch(s.title) === normalizeSectionTitleForMatch(token)
      )
    );
  }, [sections, getSectionById]);

  // Format input for display (replace tokens with badges) - now tree-aware with breadcrumb
  const formatInputForDisplay = useCallback((text: string, mentionList: DocumentMention[], activeSections: SectionNode[] = []): string => {
    let formatted = text;
    mentionList.forEach((mention) => {
      const token = `@{${mention.id}}`;
      formatted = formatted.replace(token, `@${mention.title}`);
    });

    const sectionMatches = formatted.match(/#{([^}]+)}/g);
    if (sectionMatches) {
      sectionMatches.forEach((token) => {
        const secId = token.slice(2, -1);
        const matchedSec = activeSections.find((section) => section.id === secId) || sectionForToken(secId);
        if (matchedSec) {
          const label = matchedSec.breadcrumb.length > 0 ? `${matchedSec.breadcrumb[matchedSec.breadcrumb.length - 1]} > ${matchedSec.title}` : matchedSec.title;
          formatted = formatted.replace(token, `#${label}`);
        }
      });
    }
    return formatted;
  }, [sectionForToken]);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setRawInput(value);
    setHistoryIndex(-1);

    const cursorPosition = e.target.selectionStart;
    const beforeCursor = value.slice(0, cursorPosition);
    const atMatch = beforeCursor.match(/@(\w*)$/);
    const hashMatch = beforeCursor.match(/#([^#\s]*)$/);

    if (atMatch) {
      setShowMentionPopup(true);
      setMentionQuery(atMatch[1]);
      setMentionCursorIndex(0);
      setShowSectionPopup(false);
    } else if (hashMatch) {
      setShowSectionPopup(true);
      setSectionQuery(hashMatch[1]);
      setShowMentionPopup(false);
    } else {
      setShowMentionPopup(false);
      setMentionQuery("");
      setShowSectionPopup(false);
      setSectionQuery("");
    }

    const { mentions: newMentions } = parseMentions(value);
    setMentions(newMentions);

    // If section token is deleted, clear selected section
    // Keep boolean token detection stateless across keystrokes. SECTION_REGEX
    // is global for match/replace elsewhere, and test() otherwise advances its
    // lastIndex and reports a still-visible token as missing on the next edit.
    SECTION_REGEX.lastIndex = 0;
    const hasSectionToken = SECTION_REGEX.test(value);
    SECTION_REGEX.lastIndex = 0;
    let nextSections = selectedSections;
    if (!hasSectionToken) {
      setSelectedSections([]);
      nextSections = [];
    } else {
      const tokenIds = value.match(SECTION_REGEX)?.map((token) => token.slice(2, -1)) ?? [];
      const tokenSections = tokenIds
        .map((token) => sectionForToken(token))
        .filter((section): section is SectionNode => Boolean(section));
      nextSections = selectedSections.filter(
        (section) =>
          tokenSections.some((resolved) => resolved.id === section.id) ||
          tokenIds.includes(section.id)
      );
      setSelectedSections(nextSections);
    }

    setInput(formatInputForDisplay(value, newMentions, nextSections));
  };

  const handleSelectDocument = (doc: { id: string; title: string }) => {
    if (!textareaRef.current) return;

    const textarea = textareaRef.current;
    const cursorPosition = textarea.selectionStart;
    const value = rawInput;

    // Find the @ position
    const beforeCursor = value.slice(0, cursorPosition);
    const atMatch = beforeCursor.match(/@(\w*)$/);

    if (atMatch) {
      const atPosition = cursorPosition - atMatch[0].length;
      const mentionToken = `@{${doc.id}}`;
      const newValue =
        value.slice(0, atPosition) + mentionToken + " " + value.slice(cursorPosition);

      setRawInput(newValue);
      setInput(formatInputForDisplay(newValue, [...mentions, { id: doc.id, title: doc.title, index: atPosition }], selectedSections));
      setShowMentionPopup(false);

      // Set cursor after the mention
      setTimeout(() => {
        const newPosition = atPosition + mentionToken.length + 1;
        textarea.setSelectionRange(newPosition, newPosition);
        textarea.focus();
      }, 0);
    }
  };

  const handleClearSectionQuery = () => {
    const textarea = textareaRef.current;
    const cursorPosition = textarea ? textarea.selectionStart : rawInput.length;
    const beforeCursor = rawInput.slice(0, cursorPosition);
    const hashMatch = beforeCursor.match(/#([^#\s]*)$/);
    if (hashMatch) {
      const hashPosition = cursorPosition - hashMatch[0].length;
      const nextValue = rawInput.slice(0, hashPosition + 1) + rawInput.slice(cursorPosition);
      setRawInput(nextValue);
      setInput(formatInputForDisplay(nextValue, mentions, selectedSections));
      setTimeout(() => {
        const nextPosition = hashPosition + 1;
        textarea?.setSelectionRange(nextPosition, nextPosition);
        textarea?.focus();
      }, 0);
    }
    setSectionQuery("");
  };

  const handleSelectSection = (sec: SectionNode) => {
    if (!textareaRef.current) return;

    const textarea = textareaRef.current;
    const cursorPosition = textarea.selectionStart;
    const value = rawInput;

    const beforeCursor = value.slice(0, cursorPosition);
    const hashMatch = beforeCursor.match(/#([^#\s]*)$/);

    if (hashMatch) {
      const hashPosition = cursorPosition - hashMatch[0].length;
      // Insert the section's stable id, not its title: the chip filter, the
      // display formatter, and history restore all key on ids, and a title
      // token was dropped by the very next keystroke (issue #44 bug 03).
      // Titles may also contain characters that break the token itself.
      const sectionToken = `#{${sec.id}}`;
      const newValue =
        value.slice(0, hashPosition) + sectionToken + " " + value.slice(cursorPosition);

      setRawInput(newValue);
      const selectedWithDocument = { ...sec, documentId: targetDocId };
      const nextSections = [...selectedSections.filter((section) => section.id !== sec.id), selectedWithDocument];
      setSelectedSections(nextSections);
      setShowSectionPopup(false);

      setInput(formatInputForDisplay(newValue, mentions, nextSections));

      setTimeout(() => {
        const newPosition = hashPosition + sectionToken.length + 1;
        textarea.setSelectionRange(newPosition, newPosition);
        textarea.focus();
      }, 0);
    }
  };

  const handleRemoveDocumentQaSection = (id: string) => {
    if (isProcessing) return;
    const removed = selectedSections.find((section) => section.id === id);
    const nextSections = selectedSections.filter((section) => section.id !== id);
    setSelectedSections(nextSections);
    if (removed) {
      const newRaw = rawInput
        .replace(`#{${removed.title}}`, "")
        .replace(`#{${removed.id}}`, "")
        .replace(/\s{2,}/g, " ")
        .trim();
      setRawInput(newRaw);
      setInput(formatInputForDisplay(newRaw, mentions, nextSections));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    // Cmd/Ctrl+Shift+K starts a new conversation.
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === "K" || e.key === "k")) {
      e.preventDefault();
      handleNewChat();
      return;
    }
    if (showMentionPopup) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionCursorIndex((prev) =>
          prev < filteredDocuments.length - 1 ? prev + 1 : prev
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionCursorIndex((prev) => (prev > 0 ? prev - 1 : 0));
      } else if (e.key === "Enter" && filteredDocuments.length > 0) {
        e.preventDefault();
        handleSelectDocument(filteredDocuments[mentionCursorIndex]);
      } else if (e.key === "Escape") {
        setShowMentionPopup(false);
      }
    } else if (showSectionPopup) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        sectionPicker.next();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        sectionPicker.previous();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        sectionPicker.expandActive();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        sectionPicker.collapseActive();
      } else if (e.key === "Enter" && sectionPicker.activeRow) {
        e.preventDefault();
        handleSelectSection(sectionPicker.activeRow.node);
      } else if (e.key === "Escape") {
        setShowSectionPopup(false);
      }
    } else if (e.key === "ArrowUp") {
      const textarea = textareaRef.current;
      if (textarea && textarea.selectionStart === 0 && userQueries.length > 0) {
        e.preventDefault();
        // Prefer the raw token history: formatted message contents have no
        // `#{...}` tokens, so restoring from them drops the section chips.
        const history = rawQueryHistory.length > 0 ? rawQueryHistory : userQueries;
        const nextIndex = historyIndex + 1;
        if (nextIndex < history.length) {
          if (historyIndex === -1) {
            setInputDraft(rawInput);
          }
          setHistoryIndex(nextIndex);
          const historicalQuery = history[nextIndex];
          setRawInput(historicalQuery);
          const { mentions: newMentions } = parseMentions(historicalQuery);
          setMentions(newMentions);
          const historicalSections = (historicalQuery.match(SECTION_REGEX) ?? [])
            .map((token) => sectionForToken(token.slice(2, -1)))
            .filter((section): section is SectionNode => Boolean(section));
          setSelectedSections(historicalSections);
          setInput(formatInputForDisplay(historicalQuery, newMentions, historicalSections));
        }
      }
    } else if (e.key === "ArrowDown") {
      const textarea = textareaRef.current;
      if (textarea && textarea.selectionStart === textarea.value.length && historyIndex >= 0) {
        e.preventDefault();
        const history = rawQueryHistory.length > 0 ? rawQueryHistory : userQueries;
        const nextIndex = historyIndex - 1;
        setHistoryIndex(nextIndex);

        let newQuery = "";
        if (nextIndex === -1) {
          newQuery = inputDraft;
        } else {
          newQuery = history[nextIndex] ?? userQueries[nextIndex] ?? "";
        }
        
        setRawInput(newQuery);
        const { mentions: newMentions } = parseMentions(newQuery);
        setMentions(newMentions);
        const historicalSections = (newQuery.match(SECTION_REGEX) ?? [])
          .map((token) => sectionForToken(token.slice(2, -1)))
          .filter((section): section is SectionNode => Boolean(section));
        setSelectedSections(historicalSections);
        setInput(formatInputForDisplay(newQuery, newMentions, historicalSections));
      }
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleRemoveMention = (mentionId: string) => {
    if (isProcessing) return;
    const token = `@{${mentionId}}`;
    const newValue = rawInput.replace(token, "");
    setRawInput(newValue);
    const { mentions: newMentions } = parseMentions(newValue);
    setMentions(newMentions);
    setInput(formatInputForDisplay(newValue, newMentions, selectedSections));
  };

  const libraryLabel = collectionName
    ? t("qaWorkspace.collectionScope", { name: collectionName }) : t("tabs.wholeLibrary");
  const sourceLabel = selectedSections.length > 0 ? selectedSections.map((section) => section.title).join(", ")
    : mentions.length > 0 ? mentions.map((mention) => mention.title).join(", ")
      : selectedDocumentId ? documents.find((doc) => doc.id === selectedDocumentId)?.title ?? t("qaSources.documentUnavailable") : libraryLabel;
  const effectiveScopeLabel = webSearchEnabled ? t("qaWorkspace.withWeb", { scope: sourceLabel }) : sourceLabel;
  const qaDraft = useMemo(() => normalizeQaDraft({ text: rawInput, sections: selectedSections, contextPassage }), [rawInput, selectedSections, contextPassage]);
  const focusQuestion = useCallback(() => {
    window.requestAnimationFrame(() => {
      const input = textareaRef.current;
      if (input && !input.closest('[aria-hidden="true"]')) input.focus();
    });
  }, []);
  const focusComposer = useCallback(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) focusQuestion();
  }, [focusQuestion]);
  const hydrateFromSession = (session: DocumentQaSession) => {
    const draft = normalizeQaDraft(session.draft);
    const parsedMentions = parseMentions(draft.text).mentions;
    const restoredSections: SectionNode[] = draft.sections.map((section) => ({
      ...section, content: "", preview: "", children: [], breadcrumb: [], level: 1, parentId: null,
    }));
    restoredTargetRef.current = parsedMentions[0]?.id ?? session.selectedDocumentId;
    setMessages(session.messages);
    setAssistantScope(session.scope ?? (session.selectedDocumentId ? "document" : "library"));
    setSelectedDocumentId(session.selectedDocumentId);
    setWebSearchEnabled(session.webSearchEnabled);
    setRawInput(draft.text);
    setMentions(parsedMentions);
    setSelectedSections(restoredSections);
    setInput(formatInputForDisplay(draft.text, parsedMentions, restoredSections));
    setContextPassage(draft.contextPassage);
    setDetectedChapter(null);
    setHistoryIndex(-1);
    setRawQueryHistory([]);
    setProviderError(null);
    setRetryTurnId(null);
    restoreRetryRef.current = null;
    setShowMentionPopup(false);
    setShowSectionPopup(false);
    setSourcePickerOpen(false);
    setHistoryOpen(false);
  };
  const workspace = useDocumentQaWorkspace({
    snapshot: { scope: assistantScope, messages, selectedDocumentId, webSearchEnabled, draft: qaDraft, documentName: sourceLabel },
    restore: hydrateFromSession, isActive: workspaceIsActive, isProcessing, focus: focusComposer,
  });
  const handleNewChat = () => { if (!isProcessing) workspace.newConversation(); };
  const confirmClearActiveConversation = () => {
    if (isProcessing) return;
    clearMessages();
    setProviderError(null);
    setShowClearConfirm(false);
  };
  const prepareStarter = (kind: "connections" | "viewpoints" | "summary") => {
    if (rawInput.trim() || isProcessing) return;
    if (kind === "summary" && !selectedDocumentId) {
      setSummaryAfterPick(true);
      setSourcePickerOpen(true);
      return;
    }
    const prompt = t(`qaWorkspace.prompt.${kind}`);
    setRawInput(prompt);
    setInput(prompt);
    textareaRef.current?.focus();
  };
  const selectSource = (id: string) => {
    if (isProcessing) return;
    setSelectedDocumentId(id);
    setAssistantScope(id ? "document" : "library");
    if (summaryAfterPick && id && !rawInput.trim()) {
      const prompt = t("qaWorkspace.prompt.summary");
      setRawInput(prompt);
      setInput(prompt);
      focusQuestion();
    }
    setSummaryAfterPick(false);
  };
  const openWorkspaceSettings = () => {
    if (workspace.flush()) {
      localStorage.setItem("plethora_settings_initial_tab", "ai");
      useTabsStore.getState().addTab(createCanonicalTab("settings"));
    }
  };
  const importWorkspaceDocuments = async () => {
    if (!workspace.flush()) return;
    try {
      await useDocumentStore.getState().openFilePickerAndImport();
    } catch {
      setProviderError(t("mainLayout.importFailed"));
    }
  };

  // Get document content for context (chapter-aware)
  const getDocumentContent = async (
    documentId: string, 
    chapterRef?: ChapterReference | null
  ): Promise<{ content: string; isChapterSpecific: boolean; chapterNumber?: number }> => {
    try {
      const doc = await getDocument(documentId);
      const docTitle = doc?.title || "Unknown Document";

      let documentContent = doc?.content || "";
      if (doc?.fileType === "youtube") documentContent = await loadDocumentQaText(documentId, { getDocument, extractDocumentText });

      // If no content stored, try to extract from the document (e.g., PDF)
      if (!documentContent) {
        try {
          const extractionResult = await extractDocumentText(documentId);
          if (extractionResult.content) {
            documentContent = extractionResult.content;
          }
        } catch (extractionError) {
          console.warn(`Failed to extract text from document ${documentId}:`, extractionError);
        }
      }

      // If chapter reference detected and we have content, extract that chapter
      if (chapterRef && documentContent) {
        const maxTokens = contextWindowTokens && contextWindowTokens > 0 ? contextWindowTokens : 4000;
        const chapterContext = buildChapterQAContext(docTitle, documentContent, chapterRef.number, maxTokens);
        
        return {
          content: chapterContext,
          isChapterSpecific: true,
          chapterNumber: chapterRef.number,
        };
      }

      // If document has content, use it (with truncation if needed). Video
      // transcripts are never head-sliced: the video planner decides coverage.
      if (documentContent) {
        const maxTokens = contextWindowTokens && contextWindowTokens > 0 ? contextWindowTokens : 4000;
        const content = truncateLegacyQaContext(
          documentContent,
          maxTokens,
          isVideoDocumentFileType(doc?.fileType),
        );
        return {
          content: `Document: ${docTitle}\n\n${content}`,
          isChapterSpecific: false,
        };
      }

      // Otherwise, try to get extracts (highlights/notes) from the document
      try {
        const extracts = await getExtracts(documentId);
        if (extracts && extracts.length > 0) {
          const extractContent = extracts
            .map((e, i) => {
              let text = `[Extract ${i + 1}]`;
              if (e.page_number) text += ` (Page ${e.page_number})`;
              text += `\n${e.content}`;
              if (e.notes) text += `\nNote: ${e.notes}`;
              return text;
            })
            .join("\n\n");
          return {
            content: `Document: ${docTitle}\n\nExtracts and highlights from this document:\n\n${extractContent}`,
            isChapterSpecific: false,
          };
        }
      } catch (extractError) {
        console.warn(`Failed to get extracts for document ${documentId}:`, extractError);
      }

      return {
        content: `Document: ${docTitle}\n\n(No content or extracts available. This document may be a PDF or file that hasn't been processed yet.)`,
        isChapterSpecific: false,
      };
    } catch (error) {
      console.error(`Failed to get document ${documentId}:`, error);
      return {
        content: `Document ID: ${documentId}\n\n(Error loading content)`,
        isChapterSpecific: false,
      };
    }
  };

  const loadDocumentText = async (documentId: string): Promise<string> => {
    return loadDocumentQaText(documentId, { getDocument, extractDocumentText });
  };

  // Build aggregated content from mentioned documents (chapter-aware or section-aware)
  const buildMultiDocumentContext = async (
    documentIds: string[],
    chapterRef?: ChapterReference | null,
    focusedSection?: FocusedSectionContextResult | null
  ): Promise<{ content: string; isChapterSpecific: boolean; chapterNumber?: number; isSectionSpecific?: boolean; sectionTitle?: string }> => {
    if (documentIds.length === 0) {
      // If no documents mentioned, search all documents
      return {
        content: "",
        isChapterSpecific: false,
      };
    }

    if (focusedSection?.ok) {
      const docTitle = documents.find((d) => d.id === documentIds[0])?.title || "Document";
      const titles = focusedSection.labels.join(", ");
      return {
        content: `Document: ${docTitle}\nFocused Section(s): ${titles}\n\n${focusedSection.content}`,
        isChapterSpecific: false,
        isSectionSpecific: true,
        sectionTitle: titles,
      };
    }

    // Get content for each document (with chapter extraction if referenced)
    const results = await Promise.all(
      documentIds.map((id) => getDocumentContent(id, chapterRef))
    );

    const isChapterSpecific = results.some(r => r.isChapterSpecific);
    const chapterNumber = results.find(r => r.chapterNumber)?.chapterNumber;

    // Combine contents
    let combined = results.map(r => r.content).join("\n\n---\n\n");

    // Rough token estimation and truncation. A single video document is
    // exempt (complete-transcript grounding); mixed or non-video sets keep the
    // legacy bounded context.
    const maxTokens = contextWindowTokens && contextWindowTokens > 0 ? contextWindowTokens : 4000;
    const singleVideoDocument =
      documentIds.length === 1 &&
      isVideoDocumentFileType(documents.find((document) => document.id === documentIds[0])?.fileType);
    combined = truncateLegacyQaContext(combined, maxTokens, singleVideoDocument);

    return {
      content: combined,
      isChapterSpecific,
      chapterNumber,
    };
  };

  const parseToolCalls = (content: string) => parseAssistantToolCalls(content, ["create_qa_card", "create_cloze_card", "batch_create_cards", "create_extract", "create_deck"]);

  const documentTitleFromStore = (documentId?: string): string | undefined => {
    if (!documentId) return undefined;
    return documents.find((document) => document.id === documentId)?.title
      ?? (currentDocument?.id === documentId ? currentDocument.title : undefined);
  };

  const resolveDocumentTitleForCards = async (documentId?: string): Promise<string | undefined> => {
    const storedTitle = documentTitleFromStore(documentId)?.trim();
    if (storedTitle) return storedTitle;
    if (!documentId) return undefined;
    try {
      return (await getDocument(documentId))?.title?.trim() || undefined;
    } catch (error) {
      console.warn("[Document Q&A] Could not resolve document title for generated-card deck:", error);
      return undefined;
    }
  };

  const toolDocumentId = (
    parameters: Record<string, unknown>,
    sourceContext?: FocusedSectionContextResult["source"],
  ): string | undefined => {
    const focusedDocumentId = sourceContext?.documentId || targetDocId;
    if (focusedDocumentId) return focusedDocumentId;
    return typeof parameters.document_id === "string" && parameters.document_id.trim()
      ? parameters.document_id
      : undefined;
  };

  const normalizeToolParameters = (
    toolName: string,
    parameters: Record<string, unknown>,
    sourceContext?: FocusedSectionContextResult["source"],
    documentTitleOverride?: string,
    documentIdOverride?: string,
  ) => {
    return normalizeAssistantToolParameters(toolName, parameters, {
      documentId: documentIdOverride ?? toolDocumentId(parameters, sourceContext),
      sourceEnvelope: qaTurnSourceRef.current?.documentId === (documentIdOverride ?? toolDocumentId(parameters, sourceContext)) ? qaTurnSourceRef.current : undefined,
      documentTitle: documentTitleOverride ?? documentTitleFromStore(documentIdOverride ?? toolDocumentId(parameters, sourceContext)),
    });
  };

  const deckNameFromParameters = (parameters: Record<string, unknown>): string | undefined => {
    const tags = Array.isArray(parameters.tags) ? parameters.tags.map(String) : [];
    const deckTag = tags.find((tag) => tag.toLowerCase().startsWith("deck:"));
    return getDocumentDeckName(deckTag?.slice(5));
  };

  const upsertDocumentDeckForParameters = (
    toolName: string,
    parameters: Record<string, unknown>,
    sourceContext?: FocusedSectionContextResult["source"],
    documentIdOverride?: string,
  ) => {
    if (!CARD_CREATION_TOOL_NAMES.has(toolName)) return;
    const deckName = deckNameFromParameters(parameters);
    if (!deckName) return;
    const documentId = documentIdOverride ?? toolDocumentId(parameters, sourceContext);
    useStudyDeckStore.getState().addDeck(
      deckName,
      [deckName],
      documentId,
      documentId ? "all" : "tags",
    );
  };

  const executeToolCalls = async (messageId: string, calls: ToolCall[], sourceContext?: FocusedSectionContextResult["source"]) => {
    const results: Array<{ name: string; status: "success" | "error"; error?: string }> = [];
    const batchDeckNames: string[] = [];
    const resolvedTitles = new Map<string, string | undefined>();

    for (let index = 0; index < calls.length; index += 1) {
      const call = calls[index];
      if (call.parameters.preview_only === true) {
        updateToolCall(messageId, index, { status: "success", result: { preview_only: true } });
        continue;
      }
      const documentId = toolDocumentId(call.parameters, sourceContext);
      let resolvedDocumentTitle: string | undefined;
      if (documentId && ATTACHABLE_TOOL_NAMES.has(call.name)) {
        if (!resolvedTitles.has(documentId)) {
          resolvedTitles.set(documentId, await resolveDocumentTitleForCards(documentId));
        }
        resolvedDocumentTitle = resolvedTitles.get(documentId);
      }
      let parameters = withCardCandidateIdentities(messageId, index, { ...call, parameters: normalizeToolParameters(call.name, call.parameters, sourceContext, resolvedDocumentTitle) });
      if (qaTurnSourceRef.current) parameters.source_envelope = qaTurnSourceRef.current;

      if (documentId && CARD_CREATION_TOOL_NAMES.has(call.name) && !getDocumentDeckName(resolvedDocumentTitle)) {
        const errorMsg = "Could not save this card because the source document title could not be resolved. Reopen the document and retry.";
        updateToolCall(messageId, index, {
          parameters,
          result: errorMsg,
          status: "error",
        });
        results.push({ name: call.name, status: "error", error: errorMsg });
        continue;
      }

      // If this is a card/extract call and we created decks earlier in this batch,
      // ensure the card tags include the deck names so tag-based filtering works.
      if (batchDeckNames.length > 0) {
        const cardTools = new Set(["create_qa_card", "create_cloze_card", "batch_create_cards", "create_extract"]);
        if (cardTools.has(call.name)) {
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

      updateToolCall(messageId, index, { parameters });

      try {
        const result = await callAppMCPTool(call.name, parameters);
        
        if (call.name === "batch_create_cards") {
          const summary = summarizeBatchCardResults(result, Array.isArray(parameters.cards) ? parameters.cards.length : 0);
          updateToolCall(messageId, index, { result, status: summary.failed ? "error" : "success" });
          results.push({ name: call.name, status: summary.failed ? "error" : "success" });
        } else if (result.isError) {
          updateToolCall(messageId, index, {
            result,
            status: "error",
          });
          results.push({ name: call.name, status: "error", error: "Tool returned error" });
        } else {
          updateToolCall(messageId, index, {
            result,
            status: "success",
          });
          results.push({ name: call.name, status: "success" });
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

        // Upsert the document-title deck after a successful card write. Calling
        // addDeck for an existing name repairs older tag-only decks by binding
        // them to the source document and including legacy untagged cards.
        if (!result.isError && CARD_CREATION_TOOL_NAMES.has(call.name)) {
          upsertDocumentDeckForParameters(call.name, parameters, sourceContext);
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        updateToolCall(messageId, index, {
          result: errorMsg,
          status: "error",
        });
        results.push({ name: call.name, status: "error", error: errorMsg });
      }
    }
  };

  const messageDocumentId = (message: Message): string | undefined => {
    const callDocumentId = message.toolCalls
      ?.map((call) => call.parameters.document_id)
      .find((value): value is string => typeof value === "string" && Boolean(value.trim()));
    return message.sourceContext?.documentId
      ?? message.sourceDocuments?.[0]
      ?? callDocumentId
      ?? undefined;
  };

  // Repair successful Document Q&A card sets created by older builds. Session
  // messages retain document ownership even when their deck tag was omitted,
  // so a document-bound title deck can recover those cards on reopen.
  useEffect(() => {
    const bindings = new Map<string, { name: string; documentId: string }>();
    for (const message of messages) {
      const documentId = messageDocumentId(message);
      if (!documentId) continue;
      for (const call of message.toolCalls ?? []) {
        if (!CARD_CREATION_TOOL_NAMES.has(call.name) || call.status !== "success") continue;
        const deckName = deckNameFromParameters(call.parameters)
          ?? getDocumentDeckName(documentTitleFromStore(documentId));
        if (deckName) bindings.set(`${documentId}:${deckName.toLowerCase()}`, { name: deckName, documentId });
      }
    }
    const store = useStudyDeckStore.getState();
    for (const binding of bindings.values()) {
      store.addDeck(binding.name, [binding.name], binding.documentId, "all");
    }
  }, [currentDocument, documents, messages]);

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

  const createChatDeck = (name: string, documentId?: string) => {
    useStudyDeckStore.getState().addDeck(name, [name], documentId, documentId ? "all" : "tags");
    toast.success("Deck created", `“${name}” is ready in Review.`);
  };

  const openChatDeck = (name: string) => {
    const deck = findChatDeck(name);
    if (!deck) {
      toast.error("Deck unavailable", `Create “${name}” first.`);
      return;
    }
    useReviewStore.getState().setSelectedDeckId(deck.id);
    useReviewStore.getState().setReviewTabMode("deck-manager");
    useTabsStore.getState().addTab({
      title: "Review",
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
    if (success) toast.success("Flashcards copied", `${artifacts.length} card${artifacts.length === 1 ? "" : "s"} copied to the clipboard.`);
    else toast.error("Could not copy flashcards");
    return success;
  };

  const retryChatCard = async (messageId: string, artifact: ChatFlashcardArtifact) => {
    const message = messages.find((item) => item.id === messageId);
    const call = message?.toolCalls?.[artifact.callIndex];
    const retryKey = `${messageId}:${artifact.callIndex}`;
    if (!call || artifact.status !== "failed" || artifact.retryable === false || cardRetriesRef.current.has(retryKey)) return;
    cardRetriesRef.current.add(retryKey);
    const cards = Array.isArray(call.parameters.cards) ? call.parameters.cards : [];
    const candidateIndex = artifact.candidateIndex;
    const parameters = candidateIndex !== undefined ? { ...call.parameters, cards: [cards[candidateIndex]] } : call.parameters;
    updateToolCall(messageId, artifact.callIndex, { parameters: { ...call.parameters, retrying_candidate: candidateIndex ?? 0 } });
    try {
      const result = await callAppMCPTool(call.name, parameters);
      const merged = candidateIndex !== undefined ? mergeBatchCandidateResult(call.result, cards.length, candidateIndex, result, artifact.proposalId) : result;
      const failed = candidateIndex !== undefined ? summarizeBatchCardResults(merged, cards.length).failed > 0 : result.isError || !extractPersistedCardId(result);
      updateToolCall(messageId, artifact.callIndex, { parameters: call.parameters, result: merged, status: failed ? "error" : "success" });
      if (!failed) upsertDocumentDeckForParameters(call.name, parameters, message.sourceContext, parameters.document_id as string | undefined);
    } catch (error) {
      const failure = { results: [{ success: false, error: safeCardCreationError(error) }] };
      updateToolCall(messageId, artifact.callIndex, { parameters: call.parameters, status: "error", result: candidateIndex !== undefined
        ? mergeBatchCandidateResult(call.result, cards.length, candidateIndex, failure, artifact.proposalId) : safeCardCreationError(error) });
    } finally { cardRetriesRef.current.delete(retryKey); }
  };

  const trackNotebookEvent = useCallback((event: string, payload: Record<string, unknown> = {}) => {
    if (!analyticsEnabled) return;
    const detail = {
      event,
      payload,
      ts: Date.now(),
    };
    window.dispatchEvent(new CustomEvent("plethora:analytics", { detail }));
  }, [analyticsEnabled]);

  const handleResearchSelection = () => {
    if (!researchEditorRef.current) return;
    const editor = researchEditorRef.current;
    const range = createSelectionRange(researchDraft, editor.selectionStart, editor.selectionEnd);
    setSelectedRange(range);
  };

  const handleRunNotebookResearch = async (source: "notebooklm" | "brainstorm" = "notebooklm") => {
    if (!researchSession || !researchQuery.trim()) return;
    setResearchStatus("loading");
    setResearchError(null);
    setSaveMessage(null);

    try {
      const { session } = await orchestrateNotebooklmResearch({
        documentId: researchSession.documentId,
        notebookId: activeNotebookId,
        query: researchQuery.trim(),
        mode: "deep",
        from: "web",
        source,
        session: researchSession,
        retryCount: 2,
        timeoutMs: 30000,
      });
      setResearchSession(session);
      setResearchDraft(session.draftText);
      setResearchStatus("success");
      trackNotebookEvent("document_qa_notebooklm_research_success", {
        documentId: researchSession.documentId,
        source,
      });
    } catch (error) {
      const typed = error as NotebookLMResearchError | Error;
      const message = typed instanceof Error ? typed.message : "NotebookLM research failed";
      setResearchError(message);
      setResearchStatus("error");
      trackNotebookEvent("document_qa_notebooklm_research_error", {
        error: message,
      });
    }
  };

  const handleCreateClozeDraft = () => {
    if (!researchSession || !selectedRange) return;
    const clozeText = buildClozeFromSelection(researchDraft, selectedRange);
    const draft = createArtifactDraft(researchSession, "cloze", selectedRange, { clozeText });
    const updatedSession = upsertArtifactDraft(researchSession, draft);
    setResearchSession(updatedSession);
    setArtifactDraft(draft);
    setSaveMessage(null);
    trackNotebookEvent("document_qa_cloze_draft_created", { documentId: researchSession.documentId });
  };

  const handleCreateQaDraft = () => {
    if (!researchSession || !selectedRange) return;
    const qa = buildQaFromSelection(selectedRange);
    const draft = createArtifactDraft(researchSession, "qa", selectedRange, qa);
    const updatedSession = upsertArtifactDraft(researchSession, draft);
    setResearchSession(updatedSession);
    setArtifactDraft(draft);
    setSaveMessage(null);
    trackNotebookEvent("document_qa_qa_draft_created", { documentId: researchSession.documentId });
  };

  const handleSaveArtifactDraft = async () => {
    if (!artifactDraft || !researchSession) return;

    const documentId = researchSession.documentId;
    if (!documentId) {
      setSaveMessage("Select a document before saving a card.");
      return;
    }

    setIsSavingArtifact(true);
    setSaveMessage(null);
    try {
      const documentTitle = await resolveDocumentTitleForCards(documentId);
      const deckName = getDocumentDeckName(documentTitle);
      if (!deckName) {
        throw new Error("Could not save this card because the source document title could not be resolved. Reopen the document and retry.");
      }
      const tags = [
        "notebooklm",
        "document-qa",
        `research-session:${artifactDraft.provenance.sessionId}`,
        `deck:${deckName}`,
      ];

      let result: Awaited<ReturnType<typeof callAppMCPTool>>;
      if (artifactDraft.type === "cloze" && artifactDraft.clozeText) {
        result = await callAppMCPTool("create_cloze_card", {
          text: artifactDraft.clozeText,
          document_id: documentId,
          tags,
        });
      } else if (artifactDraft.type === "qa" && artifactDraft.question && artifactDraft.answer) {
        result = await callAppMCPTool("create_qa_card", {
          question: artifactDraft.question,
          answer: artifactDraft.answer,
          document_id: documentId,
          tags,
        });
      } else {
        throw new Error("Draft is incomplete. Fill all required fields first.");
      }
      if (result.isError) throw new Error("The card tool could not save this draft.");
      useStudyDeckStore.getState().addDeck(deckName, [deckName], documentId, "all");

      setSaveMessage("Card saved successfully.");
      setArtifactDraft(null);
      trackNotebookEvent("document_qa_artifact_saved", { type: artifactDraft.type, documentId });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save artifact";
      setSaveMessage(message);
      trackNotebookEvent("document_qa_artifact_save_error", { error: message });
    } finally {
      setIsSavingArtifact(false);
    }
  };

  const stopAssistantTurn = () => {
    qaAttemptRef.current += 1;
    qaAbortRef.current?.abort();
    qaAbortRef.current = null;
    setPendingReply(undefined);
    setIsProcessing(false);
    restoreRetryRef.current?.();
  };

  const handleSendMessage = async () => {
    if (!rawInput.trim() || isProcessing) return;

    const tokenIds = [...rawInput.matchAll(/@{([^}]+)}/g)].map((match) => match[1]);
    const mentionedDocumentIds = tokenIds.length > 0 ? [...new Set(tokenIds)] : selectedDocumentId ? [selectedDocumentId] : [];
    const submittedScope = { conversationScope: assistantScope, label: effectiveScopeLabel, documentIds: mentionedDocumentIds, webSearch: webSearchEnabled };
    if (mentionedDocumentIds.some((id) => !documents.some((doc) => doc.id === id && !doc.isAiExcluded))) {
      setProviderError(t("qaWorkspace.sourceUnavailable"));
      return;
    }

    // Detect chapter references in the query
    const chapterRef = detectChapterReference(rawInput.replace(MENTION_REGEX, "").replace(SECTION_REGEX, ""));

    // Detect section references in the query (support multiple)
    const submittedSectionMentions = resolvePromptSectionMentions(
      rawInput,
      selectedSections,
      sections,
    );
    const hasSectionMentions = submittedSectionMentions.tokens.length > 0;
    const selectedSectionSnapshot = submittedSectionMentions.nodes;

    const userMessage: Message = {
      id: retryTurnId ?? `user-${crypto.randomUUID()}`,
      role: "user",
      content: input, // Display version with document titles
      timestamp: Date.now(),
      mentionedDocumentIds,
      submittedScope,
    };

    if (retryTurnId) updateMessage(retryTurnId, userMessage);
    else addMessage(userMessage);
    setRetryTurnId(null);
    restoreRetryRef.current = null;
    setHistoryIndex(-1);
    const savedRawInput = rawInput;
    const restoreComposer = () => {
      setRetryTurnId(userMessage.id);
      setSelectedDocumentId(selectedDocumentId);
      setWebSearchEnabled(webSearchEnabled);
      setContextPassage(contextPassage);
      setRawInput(savedRawInput);
      setMentions(parseMentions(savedRawInput).mentions);
      setSelectedSections(selectedSectionSnapshot);
      setInput(formatInputForDisplay(savedRawInput, mentions, selectedSectionSnapshot));
    };
    setRawInput("");
    setInput("");
    setMentions([]);
    setSelectedSections([]);
    setRawQueryHistory((prev) => [savedRawInput, ...prev]);
    setDetectedChapter(null);
    setProviderError(null);
    setIsProcessing(true);
    let responseCommitted = false;
    restoreRetryRef.current = restoreComposer;

    let userQuestion = savedRawInput.replace(MENTION_REGEX, "").replace(SECTION_REGEX, "").trim();
    const isTwentyRules = isTwentyRulesCommand(userQuestion);

    if (isTwentyRules && mentionedDocumentIds.length === 0 && !hasSectionMentions && !stripTwentyRulesCommand(userQuestion)) {
      addMessage({
        id: `assistant-${Date.now()}`,
        role: "assistant" as const,
        content: `${getTwentyRulesReminderMarkdown()}\n\n---\n💡 **Usage:** Mention a document using \`@\` (e.g. \`@DocumentName /20rules\`) or focus on a section to formulate atomic, high-retention flashcards adhering to spaced repetition best practices.`,
        timestamp: Date.now(),
      });
      setIsProcessing(false);
      return;
    }

    const attemptId = ++qaAttemptRef.current;
    const controller = new AbortController();
    qaAbortRef.current?.abort();
    qaAbortRef.current = controller;
    setPendingReply({ text: "", stage: "preparing" });
    const isCurrentAttempt = () => qaAttemptRef.current === attemptId && !controller.signal.aborted;

    if (isTwentyRules) {
      userQuestion = stripTwentyRulesCommand(userQuestion) || "Create atomic flashcards from the provided content strictly following Dr. Piotr Wozniak's 20 Rules of Knowledge Formulation.";
    }

    try {
      const toolIntent = isTwentyRules || /\b(flashcards?|clozes?|extracts?|create_qa_card|create_cloze_card)\b/i.test(userQuestion);
      if (!hasSectionMentions && !chapterRef && !toolIntent && !webSearchEnabled) {
        if (assistantScope !== "chat" && !(assistantScope === "document" && mentionedDocumentIds.length === 0)) {
          const message = await askQaKnowledge({ question: userQuestion, scope: submittedScope, collectionId: activeCollectionId, contextPassage,
            history: messages.filter((message) => message.role !== "system").map((message) => ({ ...message, scope: message.submittedScope?.conversationScope })),
            signal: controller.signal,
            onProgress: (stage) => { if (isCurrentAttempt()) setPendingReply((current) => current ? { ...current, stage } : current); },
            onPreview: (text) => { if (isCurrentAttempt()) setPendingReply((current) => current ? { ...current, text } : current); },
          });
          if (!isCurrentAttempt()) return;
          setSuggestSwitchToChat(message.evidence?.level === "none");
          const parsed = parseAssistantThinking(message.content);
          addMessage({ ...message, content: parsed.answer, thinking: parsed.thinking || undefined });
          restoreRetryRef.current = null;
          return;
        }
        const result = await runConfiguredAssistantTurn({ scope: assistantScope, userQuestion,
          subscriptionDiagramQuestion: assistantScope === "chat" && !contextPassage && !mentionedDocumentIds.length && !mentions.length ? userQuestion : undefined,
          documentIds: mentionedDocumentIds, sourceId: mentionedDocumentIds[0], sourceTitle: mentionedDocumentIds.length ? sourceLabel : undefined,
          selectionExcerpt: contextPassage, history: messages.filter((message) => message.role !== "system").map((message) => ({ ...message, scope: message.submittedScope?.conversationScope })),
          signal: controller.signal,
          onProgress: (stage) => { if (isCurrentAttempt()) setPendingReply((current) => current ? { ...current, stage } : current); },
          onPreview: (text) => { if (isCurrentAttempt()) setPendingReply((current) => current ? { ...current, text } : current); },
        });
        if (!isCurrentAttempt()) return;
        const parsed = parseAssistantThinking(result.answer);
        setSuggestSwitchToChat(Boolean(result.suggestSwitchToChat));
        addMessage({ id: `assistant-${Date.now()}`, role: "assistant", timestamp: Date.now(), submittedScope,
          content: parsed.answer, thinking: parsed.thinking || undefined,
          citations: result.citations?.map((source, index) => ({ documentId: source.documentId, documentTitle: source.documentTitle ?? source.documentId, chunkIndex: source.location.ordinal, chunkText: source.text, score: source.score, citationNumber: index + 1 })),
          evidence: result.evidenceLevel ? { level: result.evidenceLevel, retrievalOnly: false, mode: "semantic", documentCount: new Set(result.citations?.map((source) => source.documentId)).size, coverage: result.sourceCoverage, transcriptStatus: result.transcriptStatus } : undefined,
        });
        restoreRetryRef.current = null;
        return;
      }
      const provider = getActiveConversationCloudConfig();
      if (!provider) {
        const errorMsg = {
          id: `error-${Date.now()}`,
          role: "system" as const,
          content: t("qaWorkspace.providerMissing"),
          timestamp: Date.now(),
        };
        addMessage(errorMsg);
        setProviderError(t("qaWorkspace.providerMissing"));
        restoreComposer();
        setIsProcessing(false);
        return;
      }

      const eligible = eligibleQaSources(documents, mentionedDocumentIds, activeCollectionId, !providerAllowsKeylessAccess(provider.provider, provider.baseUrl));
      if (mentionedDocumentIds.some((id) => !eligible.some((doc) => doc.id === id))) throw new Error("qaWorkspace.sourceUnavailable");

      let focusedSectionContext: FocusedSectionContextResult | null = null;
      if (hasSectionMentions) {
        if (submittedSectionMentions.unresolved.length > 0 || submittedSectionMentions.ambiguous.length > 0) {
          const detail = [
            ...submittedSectionMentions.unresolved.map((token) => `${token} is unavailable`),
            ...submittedSectionMentions.ambiguous.map((token) => {
              const entry = submittedSectionMentions.ambiguousTitles.find((e) => e.token === token);
              return `${token} matches multiple sections${entry ? ` (${entry.titles.join(", ")})` : ""}`;
            }),
          ].join("; ");
          addMessage({
            id: `error-${Date.now()}`,
            role: "system",
            content: `Could not focus the visible section chip${detail ? `: ${detail}` : ""}. Choose it again from the current document. No LLM request was sent.`,
            timestamp: Date.now(),
          });
          restoreComposer();
          return;
        }
        if (mentionedDocumentIds.length !== 1) {
          addMessage({
            id: `error-${Date.now()}`,
            role: "system",
            content: "Section context is unavailable because a # heading must belong to one active document. Select one document and choose the heading again.",
            timestamp: Date.now(),
          });
          restoreComposer();
          return;
        }

        const documentId = mentionedDocumentIds[0];
        const requestedSections = selectedSectionSnapshot;
        const hasStructuralSections = requestedSections.some((section) =>
          section.source !== "selection" && section.source !== "media-transcript"
        );
        const currentText = hasStructuralSections
          ? await loadDocumentText(documentId)
          : fullContent;
        if (hasStructuralSections && !currentText) {
          addMessage({
            id: `error-${Date.now()}`,
            role: "system",
            content: "The selected section could not be loaded from this document. Retry text extraction or select another heading before asking again.",
            timestamp: Date.now(),
          });
          restoreComposer();
          return;
        }

        const parsedCurrentSections = buildDocumentSections(currentText).flat.map((section) => ({ ...section, documentId }));
        const currentSections = [
          ...sectionFlat.map((section) => ({ ...section, documentId })),
          ...parsedCurrentSections.filter((parsed) => !sectionFlat.some((section) => section.id === parsed.id)),
        ];
        const maxTokens = contextWindowTokens && contextWindowTokens > 0 ? contextWindowTokens : 4000;
        const policy = resolveRequestPolicy({ provider: provider.provider, providerContextTokens: provider.contextWindowTokens, providerMaxOutput: provider.maxTokens });
        const bodyTokens = scopedBodyTokenBudget({ promptBudgetTokens: Math.min(maxTokens, policy.promptBudgetTokens), instructions: (isTwentyRules ? buildTwentyRulesSystemPrompt() : "") + (provider.systemPrompt ?? ""), userPrompt: userQuestion, history: messages });
        focusedSectionContext = await resolveScopedSectionContext({ selectedSections: requestedSections, availableSections: currentSections, documentId, maxTokens: bodyTokens, currentText,
          loadCanonicalText: () => loadDocumentText(documentId) });
        if (!focusedSectionContext.ok) {
          const failed = focusedSectionContext.unresolved.map(describeSectionDiagnostic).join("; ");
          addMessage({
            id: `error-${Date.now()}`,
            role: "system",
            content: `Could not focus the selected section${failed ? `: ${failed}` : ""}. Retry text extraction or select the heading again. No LLM request was sent.`,
            timestamp: Date.now(),
          });
          restoreComposer();
          return;
        }
        if (currentText) setFullContent(currentText);
      }

      const mcpTools = (await getAppMCPTools()) || [];

      // Get document context (chapter-aware or section-aware)
      const { content: documentContext, isChapterSpecific, chapterNumber, isSectionSpecific, sectionTitle } = await buildMultiDocumentContext(
        mentionedDocumentIds,
        chapterRef,
        focusedSectionContext
      );

      let webSearchContext = "";
      if (webSearchEnabled) {
        try {
          interface BraveSearchResult {
            title: string;
            url: string;
            snippet: string;
          }
          const results = await invokeCommand<BraveSearchResult[]>("brave_web_search", { query: userQuestion });
          if (results && results.length > 0) {
            webSearchContext = "\n\n**Web Search Results (Brave Search)**:\n" +
              results.map((r, i) => `[${i + 1}] **${r.title}** (${r.url})\n   ${r.snippet}`).join("\n\n") + "\n\nUse the web search results to supplement your answer when necessary, citing them as [1], [2], etc.";
          }
        } catch (searchError) {
          console.warn("Brave Search failed:", searchError);
        }
      }

      let contextPrefix = "";
      if (isChapterSpecific && chapterNumber) {
        contextPrefix = `[Focusing on Chapter ${chapterNumber}]\n\n`;
      }

      const requestContent = createDocumentQaRequestContent({
        documentContext,
        userQuestion,
        focusLabel: isSectionSpecific ? sectionTitle : undefined,
        webSearchContext,
      });

      const userPrompt: LLMMessage = {
        role: "user",
        content: mentionedDocumentIds.length > 0
          ? `${contextPrefix}${requestContent.userPromptContent}`
          : `${webSearchContext}\n\nUser question: ${userQuestion}`.trim(),
      };

      // Include recent messages (excluding system messages) for context
      const conversationHistory: LLMMessage[] = messages
        .filter(m => m.role === "user" || m.role === "assistant")
        .filter(m => [...(m.mentionedDocumentIds ?? []), ...(m.sourceDocuments ?? [])].every((id) =>
          eligible.some((doc) => doc.id === id)))

        .map(m => ({
          role: m.role,
          content: m.role === "assistant" ? getAssistantAnswer(m.content) : m.content,
        }));

      // Freeze the selected persisted identity before provider contact.
      const sourceDocument = eligible.find((document) => document.id === mentionedDocumentIds[0]);
      qaTurnSourceRef.current = sourceDocument ? freezeAssistantSource(sourceDocument) : undefined;
      // Call LLM with conversation history
      // An empty selection makes eligibleQaSources list the collection, even for plain Chat.
      const plainChat = assistantScope === "chat" && !mentionedDocumentIds.length &&
        !conversationHistory.length && !contextPassage && !requestContent.contextContent;
      const response = await runAssistantTurn({
        signal: controller.signal,
        onProgress: (stage) => { if (isCurrentAttempt()) setPendingReply((current) => current ? { ...current, stage } : current); },
        onPreview: (text) => { if (isCurrentAttempt()) setPendingReply((current) => current ? { ...current, text } : current); },
        sourceEnvelope: qaTurnSourceRef.current,
        scope: assistantScope, userQuestion: String(userPrompt.content),
        sourceContent: requestContent.contextContent, sourceId: mentionedDocumentIds[0], sourceTitle: mentionedDocumentIds.length ? sourceLabel : undefined,
        explicitSourceContent: Boolean(focusedSectionContext?.ok || contextPassage), sourceType: isVideoDocumentFileType(targetDocument?.fileType) ? "video" : "document", selectionExcerpt: contextPassage,
        history: conversationHistory.map((message) => ({ role: message.role, content: String(message.content) })),
        provider: provider.provider, model: provider.model, apiKey: provider.apiKey, baseUrl: provider.baseUrl,
        temperature: provider.temperature, maxOutputTokens: provider.maxTokens, configuredContextTokens: provider.contextWindowTokens,
        memoryEnabled: useSettingsStore.getState().settings.ai.memoryEnabled,
        strictLocalOnly: useSettingsStore.getState().settings.ai.strictLocalOnly,
        documentsForPrivacyCheck: plainChat ? [] : eligible, tools: mcpTools, isTwentyRules, twentyRulesPrompt: buildTwentyRulesSystemPrompt(),
        systemInstruction: provider.systemPrompt,
        libraryExecutor: assistantScope === "library" ? async ({ rewrittenQuery, history, contextPassage, contextBudgetTokens, k, signal, onProgress, onAnswerPreview }) => {
          const [{ askLibrary }, { resolveEmbeddingConfigForRag }] = await Promise.all([import("../../lib/ai/tasks/definitions/libraryTask"), import("../assistant/ragConfig")]);
          return askLibrary({ query: rewrittenQuery, history, contextPassage, contextBudgetTokens, k, provider: new PinnedCloudProvider(provider), config: await resolveEmbeddingConfigForRag().catch(() => undefined), filters: { documentIds: eligible.map((doc) => doc.id) }, evidenceScope: "library", signal, onProgress, onAnswerPreview });
        } : undefined,
      });
      if (!isCurrentAttempt()) return;
      setSuggestSwitchToChat(Boolean(response.suggestSwitchToChat));

      const parsedResponse = parseAssistantThinking(response.rawContent);
      const { cleanedContent, toolCalls } = parseToolCalls(parsedResponse.answer);
      if (!allowsChatCardCreation(userQuestion)) for (const call of toolCalls) if (CARD_CREATION_TOOL_NAMES.has(call.name) || call.name === "create_deck") call.parameters = { ...call.parameters, preview_only: true };

      const assistantMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant" as const,
        content: cleanedContent || parsedResponse.answer,
        thinking: parsedResponse.thinking || undefined,
        timestamp: Date.now(),
        sourceDocuments: mentionedDocumentIds.length > 0 ? mentionedDocumentIds : undefined,
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
        sourceContext: focusedSectionContext?.ok ? focusedSectionContext.source : undefined,
      };

      addMessage({ ...assistantMessage, submittedScope });
      responseCommitted = true;
      restoreRetryRef.current = null;

      if (toolCalls.length > 0) {
        await executeToolCalls(assistantMessage.id, toolCalls, focusedSectionContext?.ok ? focusedSectionContext.source : undefined);
      }
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) return;
      const generationFailure = libraryGenerationFailureMessage(error);
      const reason = generationFailure ?? (error instanceof Error ? error.message : String(error));
      setProviderError(generationFailure ?? (reason.startsWith("qaWorkspace.") ? t(reason) : t("qaWorkspace.requestFailed", { reason })));
      if (!responseCommitted) restoreComposer();
      const errorMessage = {
        id: `error-${Date.now()}`,
        role: "system" as const,
        generationFailure: libraryGenerationFailureContext(error),
        content: generationFailure ?? `Error: ${error instanceof Error ? error.message : "Failed to get response from AI. Please check your API key and try again."}`,
        timestamp: Date.now(),
      };
      addMessage(errorMessage);
    } finally {
      if (qaAttemptRef.current === attemptId) {
        qaAbortRef.current = null;
        setPendingReply(undefined);
        setIsProcessing(false);
      }
    }
  };

  return (
    <div ref={workspaceRef} className="document-qa-workspace flex h-full min-h-0 bg-surface text-on-surface">
      <DocumentQaHistory sessions={workspace.sessions} activeId={workspace.activeId} busy={isProcessing}
        onNew={handleNewChat} onResume={workspace.resume} onRename={workspace.rename} onDelete={workspace.remove}
        open={historyOpen} onClose={() => setHistoryOpen(false)} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-outline-variant px-3 py-2 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <BookOpen className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <h1 className="text-base font-medium">{t("toolbar.documentQA")}</h1>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="text" size="icon" onClick={() => setHistoryOpen(true)} aria-label={t("qaWorkspace.history")}><List aria-hidden="true" /></Button>
            <Button variant="tonal" className="px-3" onClick={handleNewChat} disabled={isProcessing} title={t("tabs.newChatShortcut")}>
              <Plus aria-hidden="true" /><span className="hidden sm:inline">{t("qaWorkspace.newConversation")}</span>
              <span className="sr-only sm:hidden">{t("qaWorkspace.newConversation")}</span>
            </Button>
            <details className="relative">
              <summary className="md-focus-ring flex min-h-10 min-w-10 cursor-pointer list-none items-center justify-center rounded-full" aria-label={t("qaWorkspace.more")}><DotsThree aria-hidden="true" /></summary>
              <div className="absolute right-0 z-20 w-56 rounded-lg bg-surface-container-high p-2 shadow-lg">
                <Button variant="text" className="w-full justify-start px-3" disabled={isProcessing || messages.length === 0}
                  onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); setShowClearConfirm(true); }}>
                  <Trash aria-hidden="true" />{t("qaWorkspace.clearConversation")}
                </Button>
              </div>
            </details>
          </div>
        </header>
        {workspace.pending && <div role="status" className="flex flex-wrap items-center gap-2 bg-surface-container-low px-4 py-2 text-sm">
          <span className="flex-1">{t(isProcessing ? "qaWorkspace.pendingEntry" : "qaWorkspace.preparingEntry")}</span>
          {workspace.error && <Button variant="text" onClick={workspace.retryEntry}>{t("qaWorkspace.retry")}</Button>}
          <Button variant="text" onClick={workspace.dismissEntry}>{t("tabs.cancel")}</Button>
        </div>}
        {workspace.error && <p role="alert" className="px-4 py-2 text-sm text-error">{workspace.error}</p>}

      {notebookResearchEnabled && showLegacyNotebookResearch && (
        <div className="border-b border-border bg-muted/30 p-4">
          <div className="max-w-4xl mx-auto space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Flask className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">NotebookLM Research Workspace</span>
              <select
                aria-label="Research document"
                value={activeResearchDocumentId}
                onChange={(e) => setResearchDocumentId(e.target.value)}
                className="px-2 py-1 border border-border rounded bg-background text-sm"
              >
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title}
                  </option>
                ))}
              </select>
              <span className="text-xs text-muted-foreground">
                {activeNotebookId ? `Notebook: ${activeNotebookId}` : "No active NotebookLM notebook selected"}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {brainstormingPrompts.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => {
                    setResearchQuery(prompt);
                    trackNotebookEvent("document_qa_brainstorm_prompt_selected", { prompt });
                  }}
                  className="text-xs px-2 py-1 rounded-full border border-border bg-background hover:bg-muted"
                >
                  <Sparkle className="w-3 h-3 inline mr-1" />
                  {prompt.length > 54 ? `${prompt.slice(0, 54)}...` : prompt}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <textarea
                aria-label="Research query"
                value={researchQuery}
                onChange={(e) => setResearchQuery(e.target.value)}
                placeholder="Ask NotebookLM to research this document context..."
                className="w-full px-3 py-2 bg-background border border-border rounded text-sm resize-y min-h-[72px]"
              />
              <button
                onClick={() => void handleRunNotebookResearch("notebooklm")}
                disabled={researchStatus === "loading" || !researchQuery.trim()}
                className="px-4 py-2 bg-primary text-primary-foreground rounded disabled:opacity-50 flex items-center gap-2 self-start"
              >
                {researchStatus === "loading" ? <CircleNotch className="w-4 h-4 animate-spin" /> : <Sparkle className="w-4 h-4" />}
                Research
              </button>
            </div>

            <div>
              <textarea
                aria-label="Research draft"
                ref={researchEditorRef}
                value={researchDraft}
                onChange={(e) => setResearchDraft(e.target.value)}
                onSelect={handleResearchSelection}
                placeholder="NotebookLM output appears here. Edit inline, select text, then create cloze or Q&A drafts."
                className="w-full px-3 py-2 bg-background border border-border rounded text-sm min-h-[180px] font-mono"
              />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  onClick={handleCreateClozeDraft}
                  disabled={!selectedRange}
                  className="px-3 py-1.5 text-xs rounded border border-border bg-background hover:bg-muted disabled:opacity-50"
                >
                  Create Cloze Draft
                </button>
                <button
                  onClick={handleCreateQaDraft}
                  disabled={!selectedRange}
                  className="px-3 py-1.5 text-xs rounded border border-border bg-background hover:bg-muted disabled:opacity-50"
                >
                  Create Q&A Draft
                </button>
                <span className="text-xs text-muted-foreground">
                  {selectedRange
                    ? `Selected ${selectedRange.end - selectedRange.start} chars`
                    : "Select text to enable card actions"}
                </span>
              </div>
            </div>

            {researchStatus === "error" && researchError && (
              <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900 rounded px-2 py-1 flex items-center gap-1">
                <WarningCircle className="w-3 h-3" />
                {researchError}
              </div>
            )}

            {artifactDraft && (
              <div className="p-3 border border-border rounded bg-background space-y-2">
                <div className="text-sm font-semibold text-foreground">
                  {artifactDraft.type === "cloze" ? "Cloze Draft Preview" : "Q&A Draft Preview"}
                </div>
                {artifactDraft.type === "cloze" ? (
                  <textarea
                    aria-label="Cloze text"
                    value={artifactDraft.clozeText || ""}
                    onChange={(e) => setArtifactDraft({ ...artifactDraft, clozeText: e.target.value, updatedAt: Date.now() })}
                    className="w-full px-2 py-1 border border-border rounded text-sm min-h-[90px]"
                  />
                ) : (
                  <div className="space-y-2">
                    <input
                      aria-label="Flashcard question"
                      value={artifactDraft.question || ""}
                      onChange={(e) => setArtifactDraft({ ...artifactDraft, question: e.target.value, updatedAt: Date.now() })}
                      className="w-full px-2 py-1 border border-border rounded text-sm"
                      placeholder="Question"
                    />
                    <textarea
                      aria-label="Flashcard answer"
                      value={artifactDraft.answer || ""}
                      onChange={(e) => setArtifactDraft({ ...artifactDraft, answer: e.target.value, updatedAt: Date.now() })}
                      className="w-full px-2 py-1 border border-border rounded text-sm min-h-[80px]"
                      placeholder="Answer"
                    />
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void handleSaveArtifactDraft()}
                    disabled={isSavingArtifact}
                    className="px-3 py-1.5 text-xs rounded bg-primary text-primary-foreground disabled:opacity-50 flex items-center gap-1"
                  >
                    {isSavingArtifact ? <CircleNotch className="w-3 h-3 animate-spin" /> : <FloppyDisk className="w-3 h-3" />}
                    Save Card
                  </button>
                  <button
                    onClick={() => setArtifactDraft(null)}
                    className="px-3 py-1.5 text-xs rounded border border-border bg-background"
                  >
                    Cancel
                  </button>
                  <span className="text-xs text-muted-foreground">
                    Session {researchSession?.id?.slice(0, 12)}
                  </span>
                </div>
                {saveMessage && <div className="text-xs text-muted-foreground">{saveMessage}</div>}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Messages */}
      <div className={messages.length > 0 ? "min-h-0 flex-1 overflow-auto p-3 sm:p-6" : "hidden"}>
        {messages.length > 0 && (
          <div className="space-y-5 max-w-[75ch] mx-auto">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex flex-col ${message.role === "user" ? "items-end" : "items-start"}`}
              >
                {/* Message header */}
                <div className="flex items-center gap-2 mb-1">
                  {message.role === "user" ? (
                    <span className="text-xs text-muted-foreground">You</span>
                  ) : message.role === "system" ? (
                    <>
                      <Gear className="w-3 h-3 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">System</span>
                    </>
                  ) : (
                    <>
                      <Sparkle className="w-3 h-3 text-primary" />
                      <span className="text-xs text-muted-foreground">AI</span>
                    </>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {new Date(message.timestamp).toLocaleTimeString()}
                  </span>
                  {message.sourceDocuments && message.sourceDocuments.length > 0 && (
                    <span className="text-xs text-muted-foreground">
                      · {message.sourceDocuments.length} doc{message.sourceDocuments.length > 1 ? "s" : ""} referenced
                    </span>
                  )}
                </div>

                {message.submittedScope && <p className="mb-2 max-w-full break-words text-xs text-on-surface-variant">{message.submittedScope.label}</p>}
                {/* Message content */}
                <div
                  className={`max-w-full sm:max-w-[90%] rounded-lg p-3 sm:p-4 relative group ${message.role === "assistant" ? "pr-12 sm:pr-12" : ""} ${
                    message.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : message.role === "system"
                        ? "bg-muted text-muted-foreground border border-border"
                        : "bg-muted text-foreground"
                  }`}
                >
                  {message.role === "user" ? (
                    <div className="whitespace-pre-wrap">{message.content}</div>
                  ) : (
                    <>
                      {message.role === "assistant" && (
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(sourcesCopyText(getAssistantAnswer(message.content), message.citations));
                            setCopiedMessageId(message.id);
                            setTimeout(() => setCopiedMessageId(null), 2000);
                          }}
                          className="md-focus-ring absolute top-1 right-1 flex min-h-10 min-w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high"
                          title={t("qaWorkspace.copyResponse")} aria-label={t("qaWorkspace.copyResponse")}
                        >
                          {copiedMessageId === message.id ? (
                            <Check className="w-3.5 h-3.5 text-green-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <AssistantResponseContent
                        content={message.content}
                        thinking={message.thinking}
                        className="prose prose-sm max-w-none"
                      />
                      {/* Interactive sources footer — renders only when the
                          message carries structured citations (older persisted
                          messages have their sources baked into content as text
                          and must not gain a second footer). */}
                      {message.evidence && <p className="mt-3 text-xs text-on-surface-variant">
                        {t("qaWorkspace.sourcesCount", { count: message.evidence.documentCount })}
                        {message.evidence.coverage === "full" && ` · ${t("qaWorkspace.coverageFullTranscript")}`}
                        {message.evidence.coverage === "hierarchical-full" && ` · ${t("qaWorkspace.coverageHierarchicalTranscript")}`}
                        {message.evidence.coverage === "window" && ` · ${t("qaWorkspace.coverageWindow")}`}
                        {message.evidence.coverage === "chunks" && !message.evidence.retrievalOnly && ` · ${t("qaWorkspace.coverageChunks")}`}
                        {(message.evidence.transcriptStatus === "unavailable" || message.evidence.transcriptStatus === "failed") && ` · ${t("qaWorkspace.transcriptUnavailable")}`}
                        {message.evidence.retrievalOnly && ` · ${t("qaWorkspace.retrievalOnly")}`}
                        {message.evidence.level === "weak" && ` · ${t("qaWorkspace.weakEvidence")}`}
                        {message.evidence.level === "none" && ` · ${t("qaWorkspace.noEvidence")}`}
                        {message.evidence.level === "conflicting" && ` · ${t("qaWorkspace.conflictingEvidence")}`}
                      </p>}
                      {message.role === "assistant" &&
                        message.citations &&
                        message.citations.length > 0 && (
                          <details className="mt-3">
                          <summary className="md-focus-ring flex min-h-10 cursor-pointer items-center gap-2 rounded-lg text-sm font-medium text-primary">{t("qaWorkspace.showSources")}</summary>
                          <DocumentQASources citations={message.citations} />
                        </details>
                        )}
                    </>
                  )}

                  {/* Tool calls */}
                  {message.toolCalls && message.toolCalls.length > 0 && (() => {
                    const artifacts = toolCallsToFlashcardArtifacts(message.id, message.toolCalls, {
                      source: message.sourceContext,
                      timestamp: message.timestamp,
                    });
                    const genericTools = nonFlashcardToolCalls(message.toolCalls);
                    const artifactDocumentId = (messageDocumentId(message) ?? targetDocId) || undefined;
                    const deckName = getFlashcardArtifactDeckName(artifacts)
                      ?? (artifacts.length > 0
                        ? getDocumentDeckName(documentTitleFromStore(artifactDocumentId))
                        : undefined);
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
                          onCreate: () => createChatDeck(deckName, artifactDocumentId),
                          onOpen: () => openChatDeck(deckName),
                        } : undefined}
                      />
                      {genericTools.length > 0 && <div className="mt-3 space-y-2">
                      {genericTools.map((tool, idx) => (
                        <div
                          key={idx}
                          className={`text-xs px-2 py-1 rounded flex items-center gap-2 ${
                            tool.status === "success"
                              ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
                              : tool.status === "error"
                                ? "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200"
                                : "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200"
                          }`}
                        >
                          <span className="font-medium">{tool.name}</span>
                          {tool.status === "pending" && <CircleNotch className="w-3 h-3 animate-spin" />}
                        </div>
                      ))}
                    </div>}
                    </>
                    );
                  })()}
                </div>

                {/* Mentioned documents in user message */}
                {message.mentionedDocumentIds && message.mentionedDocumentIds.length > 0 && (
                  <div className="flex gap-1 mt-1">
                    {message.mentionedDocumentIds.map((docId) => {
                      const doc = documents.find((d) => d.id === docId);
                      return doc ? (
                        <span
                          key={docId}
                          className="text-xs px-2 py-0.5 bg-muted rounded text-muted-foreground flex items-center gap-1"
                        >
                          <TextT className="w-3 h-3" />
                          {doc.title}
                        </span>
                      ) : null;
                    })}
                  </div>
                )}
              </div>
            ))}
            {pendingReply && (
              <div data-pending-reply className="flex flex-col items-start gap-2">
                <div className="flex min-h-9 items-center gap-2 text-xs text-muted-foreground" role="status" aria-live="polite" aria-atomic="true">
                  <CircleNotch className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  <span>{t(CHAT_STATUS_KEYS[pendingReply.stage])}</span>
                  <Button variant="text" size="sm" className="min-h-9 px-3" onClick={stopAssistantTurn} aria-label={t("common.stop")}>
                    <Square className="mr-1 h-3 w-3" weight="fill" aria-hidden="true" />{t("common.stop")}
                  </Button>
                </div>
                {pendingReply.text && <div className="max-w-[85%] rounded-xl bg-surface-container-low px-3 py-2 text-on-surface">
                  <AssistantResponseContent content={pendingReply.text} className="text-sm" />
                </div>}
              </div>
            )}
            {isProcessing && !pendingReply && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
                <CircleNotch className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                <span>{t("qaWorkspace.processing")}</span>
                <Button variant="text" size="sm" className="min-h-9 px-3" onClick={stopAssistantTurn}>{t("common.stop")}</Button>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* The same composer moves from the start state into the conversation. */}
      <div className={`qa-composer-wrap ${messages.length === 0 ? "qa-composer-wrap--empty" : "qa-composer-wrap--conversation"}`}>
        <div className="mx-auto w-full max-w-[75ch]">
          {messages.length === 0 && <div className="qa-start-guidance mb-6">
            <h2 className="text-2xl font-medium tracking-tight sm:text-3xl">{t("qaWorkspace.heading")}</h2>
            <p className="mt-2 text-sm text-on-surface-variant">{t("qaWorkspace.intro")}</p>
          </div>}
          {documents.length === 0 && <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-surface-container-low p-3 text-sm">
            <p className="min-w-0 flex-1">{t("qaWorkspace.emptyLibrary")}</p>
            <Button variant="tonal" onClick={importWorkspaceDocuments}>{t("qaWorkspace.import")}</Button>
          </div>}
          {!aiAvailability.loading && !aiAvailability.available && !defaultSubscriptionModel && documents.length > 0 && <div className="qa-start-guidance mb-3 flex flex-wrap items-center gap-2 text-sm text-on-surface-variant">
            <p className="min-w-0 flex-1">{t("qaWorkspace.setupHint")}</p>
            <Button variant="text" onClick={openWorkspaceSettings}>{t("qaWorkspace.configure")}</Button>
          </div>}
          <div className="mb-2 flex min-w-0 flex-wrap items-center gap-2">
            <AssistantScopeSelector value={assistantScope} onChange={setAssistantScope} disabled={isProcessing} />
            <span className="text-sm text-on-surface-variant">{t("qaWorkspace.sources")}</span>
            <Button variant="tonal" className="min-w-0 max-w-full justify-start whitespace-normal px-3 text-left" disabled={isProcessing}
              aria-label={t("qaWorkspace.chooseSources")} onClick={() => setSourcePickerOpen(true)}>
              <BookOpen className="shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{effectiveScopeLabel}</span>
            </Button>
            <div className="relative">
              <Button
                ref={modelPickerTriggerRef}
                variant="outlined"
                className="min-w-0 max-w-[16rem] justify-start px-3 text-left text-xs"
                disabled={isProcessing}
                aria-label={t("assistant.modelPicker.title")}
                aria-expanded={isModelPickerOpen}
                aria-haspopup="menu"
                onClick={() => setIsModelPickerOpen((open) => !open)}
                data-qa-model-picker-trigger
              >
                <Sparkle className="shrink-0" aria-hidden="true" />
                <span className="truncate">{activeProviderLabel}</span>
              </Button>
              {isModelPickerOpen && modelPickerPosition && createPortal(
                <>
                  <div
                    className="fixed inset-0 z-[calc(var(--md-z-menu)-1)] bg-transparent"
                    onClick={() => setIsModelPickerOpen(false)}
                  />
                  <div
                    ref={modelPickerMenuRef}
                    data-qa-model-menu
                    style={{
                      position: "fixed",
                      top: modelPickerPosition.top,
                      bottom: modelPickerPosition.bottom,
                      left: modelPickerPosition.left,
                      maxHeight: modelPickerPosition.maxHeight,
                    }}
                    className="flex min-h-0 w-72 max-w-[90vw] flex-col overflow-hidden z-[var(--md-z-menu)] glass-panel-heavy rounded-xl border border-glass-border/40 shadow-glass-lg p-3 bg-card/95 backdrop-blur-md"
                  >
                    <AssistantModelPicker
                      variant="desktop"
                      providers={providerOptions}
                      configuredProviders={configuredProvidersList}
                      activeProvider={activePickerProvider}
                      getStatus={getProviderStatus}
                      onSelect={handleSelectProviderFromPicker}
                      onConfigure={() => {
                        setIsModelPickerOpen(false);
                        openWorkspaceSettings();
                      }}
                      onClose={() => setIsModelPickerOpen(false)}
                      returnFocusRef={modelPickerTriggerRef}
                    />
                  </div>
                </>,
                document.body,
              )}
            </div>
            {defaultSubscriptionModel === "chatgpt-plan" && !strictLocalOnly && (
              <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer"
                className="text-sm text-on-surface-variant underline">ChatGPT plan usage</a>
            )}
            {suggestSwitchToChat && assistantScope !== "chat" && (
              <Button variant="text" disabled={isProcessing} onClick={() => { setAssistantScope("chat"); setSuggestSwitchToChat(false); }}>
                {t("assistant.answerFrom.useGeneralKnowledge")}
              </Button>
            )}
          </div>
      {/* Mention badges, chapter detection, section focus - new tree-aware */}
      {(mentions.length > 0 || detectedChapter || selectedSections.length > 0) && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {mentions.map((mention) => (
            <span
              key={mention.id}
              className="inline-flex items-center gap-1 px-2 py-1 bg-primary/20 text-primary text-sm rounded-full"
            >
              <TextT className="w-3 h-3" />
              {mention.title}
              <button
                onClick={() => handleRemoveMention(mention.id)} disabled={isProcessing}
                aria-label={t("qaWorkspace.removeSource", { name: mention.title })}
                className="md-focus-ring flex h-10 w-10 items-center justify-center rounded-full"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          {detectedChapter && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 text-sm rounded-full">
              <BookOpen className="w-3 h-3" />
              Chapter {detectedChapter.number}
              {detectedChapter.title && `: ${detectedChapter.title}`}
            </span>
          )}
          {selectedSections.map((selectedSection) => (
            <div className="qa-section-chip" key={selectedSection.id}>
              <SectionMentionCard node={sections.find((section) => section.id === selectedSection.id) ?? selectedSection}
                onRemove={handleRemoveDocumentQaSection} />
            </div>
          ))}
        </div>
      )}


          {contextPassage && <div className="mb-3 flex items-start gap-2 rounded-lg bg-surface-container-low p-3 text-sm">
            <p className="min-w-0 flex-1 whitespace-pre-wrap line-clamp-3">{contextPassage}</p>
            <Button variant="text" size="icon" disabled={isProcessing} onClick={() => setContextPassage(undefined)} aria-label={t("qaWorkspace.removePassage")}><X /></Button>
          </div>}
          <div className="qa-question-box">
            <label className="sr-only" htmlFor="qa-question">{t("qaWorkspace.questionLabel")}</label>
            <textarea id="qa-question" ref={textareaRef} value={rawInput} onChange={handleInputChange} onKeyDown={handleKeyDown}
              placeholder={t("qaWorkspace.placeholder")} rows={messages.length === 0 ? 3 : isMobile ? 2 : 2}
              className="qa-question-input" disabled={isProcessing} />
            <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2">
              <div className="flex flex-wrap items-center gap-1">
                <Button variant="text" size="icon" disabled={isProcessing} aria-label={t("qaWorkspace.chooseDocument")} onClick={() => setSourcePickerOpen(true)}><BookOpen aria-hidden="true" /></Button>
                <Button variant="text" size="icon" disabled={isProcessing} aria-label={t("qaWorkspace.addSection")} onClick={() => setShowSectionPopup((value) => !value)}><List aria-hidden="true" /></Button>
                <Button variant={webSearchEnabled ? "tonal" : "text"} size="icon" disabled={isProcessing} aria-pressed={webSearchEnabled}
                  aria-label={t("qaWorkspace.webSearch")} title={t("qaWorkspace.webSearch")} onClick={() => setWebSearchEnabled(!webSearchEnabled)}><Globe aria-hidden="true" /></Button>
                <Button variant="text" disabled={isProcessing} className="px-3 text-xs" onClick={() => {
                  const next = isTwentyRulesCommand(rawInput) ? rawInput : `/20rules ${rawInput}`;
                  setRawInput(next);
                  setInput(formatInputForDisplay(next, mentions, selectedSections));
                  textareaRef.current?.focus();
                }} title={t("qaWorkspace.twentyRules")}>/20rules</Button>
              </div>
              <Button onClick={() => void handleSendMessage()} disabled={!rawInput.trim() || isProcessing || (documents.length === 0 && assistantScope !== "chat")} className="px-5">
                {isProcessing ? <CircleNotch className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <PaperPlaneTilt aria-hidden="true" />}
                {t("qaWorkspace.ask")}
              </Button>
            </div>
          </div>
          {workspaceError && <div role="alert" className="mt-3 rounded-lg bg-error-container p-3 text-sm text-on-error-container">
            <p>{workspaceError}</p><div className="mt-2 flex flex-wrap gap-2">
              <Button variant="outlined" disabled={isProcessing || !restoreRetryRef.current} onClick={() => restoreRetryRef.current?.()}>{t("qaWorkspace.retry")}</Button>
              <Button variant="text" onClick={openWorkspaceSettings}>{t("qaWorkspace.configure")}</Button>
            </div>
          </div>}
          {messages.length === 0 && <div className="qa-start-guidance mt-4 flex flex-wrap gap-2" aria-label={t("qaWorkspace.starters")}>
            {(["connections", "viewpoints", "summary"] as const).map((kind) => <Button key={kind} variant="outlined" className="whitespace-normal px-4 text-sm"
              disabled={Boolean(rawInput.trim()) || isProcessing || documents.length === 0} onClick={() => prepareStarter(kind)}>{t(`qaWorkspace.starter.${kind}`)}</Button>)}
          </div>}
          <p className="qa-start-guidance mt-3 text-xs leading-relaxed text-on-surface-variant">{t("qaWorkspace.evidenceHint")}</p>
        </div>

        {/* Mention autocomplete popup */}
        {showMentionPopup && filteredDocuments.length > 0 && (
          <div
            ref={mentionPopupRef}
            className="absolute bottom-full left-4 right-4 mb-2 max-w-4xl mx-auto bg-card border border-border rounded-lg shadow-lg overflow-hidden z-10"
          >
            <div className="max-h-48 overflow-auto">
              {filteredDocuments.map((doc, index) => (
                <button
                  key={doc.id}
                  onClick={() => handleSelectDocument(doc)}
                  className={`w-full px-4 py-2 text-left hover:bg-muted transition-colors flex items-center gap-3 ${
                    index === mentionCursorIndex ? "bg-muted" : ""
                  }`}
                >
                  <TextT className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-foreground truncate">
                      {doc.title}
                    </div>
                    {doc.metadata?.author && (
                      <div className="text-xs text-muted-foreground truncate">
                        {doc.metadata.author}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
            <div className="px-4 py-2 bg-muted text-xs text-muted-foreground">
              Use ↑↓ to navigate, Enter to select, Escape to close
            </div>
          </div>
        )}

        {/* Section autocomplete floating layer (portaled above the question input) */}
        {showSectionPopup && (
          <SectionMentionPopup
            rows={sectionPicker.rows}
            query={sectionQuery}
            activeIndex={sectionPicker.activeIndex}
            onSelect={handleSelectSection}
            onToggleExpand={sectionPicker.toggleExpanded}
            onClearQuery={handleClearSectionQuery}
            open={showSectionPopup}
            anchorRef={textareaRef}
            hostRef={workspaceRef}
            documentTitle={targetDocument?.title}
            topLevelCount={pickerSectionTree.length}
            totalSectionCount={pickerSectionFlat.length}
            isLoading={
              isMediaCatalogLoading ||
              (Boolean(targetDocId) && fullContentLoading && pickerSectionFlat.length === 0)
            }
            loadingLabel={isAudiobookTarget ? "Loading transcript chapters…" : t("sectionMention.indexLoading")}
            unavailableReason={
              !targetDocId ? t("sectionMention.noDocumentTargeted") : null
            }
          />
        )}
      </div>

      <DocumentQaSourcePicker open={sourcePickerOpen} onClose={() => { setSourcePickerOpen(false); setSummaryAfterPick(false); }}
        documents={documents.filter((doc) => !doc.collectionId || doc.collectionId === activeCollectionId)} selectedId={selectedDocumentId} libraryLabel={libraryLabel} onSelect={selectSource} />
      <Dialog open={showClearConfirm} onClose={() => setShowClearConfirm(false)} title={t("tabs.clearActiveChatTitle")} description={t("tabs.clearActiveChatBody")}
        footer={<><Button variant="text" onClick={() => setShowClearConfirm(false)}>{t("tabs.cancel")}</Button>
          <Button variant="destructive" disabled={isProcessing} onClick={confirmClearActiveConversation}>{t("qaWorkspace.clearConversation")}</Button></>}>
        <p className="text-sm text-on-surface-variant">{t("qaWorkspace.savedItemsUnaffected")}</p>
      </Dialog>
      </div>
    </div>
  );
}
