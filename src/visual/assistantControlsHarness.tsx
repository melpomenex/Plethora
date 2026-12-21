import { Modal } from "../components/common/Modal";
import { ReadingStopActions } from "../components/viewer/ReadingStopActions";
import { readerCalendar } from "../lib/readingContinuation/hostCalendar";
import { decide, initial } from "../lib/readingContinuation/model";
/** Composed fixture: the real AssistantPanel, theme, and sheet focus owner. */
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import { ThemeProvider } from "../contexts/ThemeContext";
import { AssistantPanel } from "../components/assistant/AssistantPanel";
import { useDialogFocus } from "../components/md3/Dialog";
import { useLLMProvidersStore } from "../stores/llmProvidersStore";
import { useSettingsStore } from "../stores/settingsStore";
import { loadLocale, type SupportedLocale } from "../lib/i18n";
import { requestLearningAgentMode } from "../lib/ai/assistant/learningAgentHandoff";
import { requestOverlayBack } from "../lib/overlayStack";
import type { Document } from "../types/document";
import type { ThemeId } from "../types/theme";

const params = new URLSearchParams(location.search);
const readerFixture = params.has("reader-selection");
const epubFixture = params.has("reader-epub");
const practiceFixture = params.has("passage-practice");
const pdfFixture = practiceFixture && params.has("reader-pdf");
const mobile = params.has("mobile");
const keyboard = params.has("keyboard");
const pickerFixture = params.has("picker");
const position = params.get("side") === "left" ? "left" : "right";
const locale: SupportedLocale = ["en","de","es","fr","ja","zh"].includes(params.get("locale") ?? "") ? params.get("locale") as SupportedLocale : "en";
const theme: ThemeId = params.get("theme") ?? "milky-matcha";
const structuredSectionContent = [
  "# Part One",
  "Part one introduces the evolutionary argument.",
  "## Chapter 1",
  "Darwin's peacock argument lives in this chapter body.",
  "### Section 1.1",
  "A nested subsection about sexual selection.",
  "## Chapter 2",
  "Another chapter inside the first part.",
  "# Part Two",
  "Part two covers cultural evolution.",
  "## Chapter 3",
  "The third chapter body.",
].join("\n\n");
const context = {
  type: "document" as const,
  documentId: "controls-fixture",
  content: params.has("sections")
    ? structuredSectionContent
    : "Music and identity: a conversation about navigating change.",
  ...(params.has("actions") ? { selection: "Complex cells convert nutrients into usable energy.", coverage: "window" as const, position: { pageNumber: 42 } } : {}),
  metadata: { title: "What this musician’s identity crisis teaches us about navigating change" },
};
const Reader = readerFixture ? (await import("../components/viewer/DocumentViewer")).DocumentViewer : null;
const EmbeddedQueueReader = readerFixture && params.has("queue-epub")
  ? (await import("../components/viewer/DocumentViewerWrapper")).DocumentViewer : null;
if (EmbeddedQueueReader) Object.defineProperty(window, "__TAURI_OS_PLUGIN_INTERNALS__", { value: { platform: "linux" } });
if (readerFixture) {
  const { useDocumentStore } = await import("../stores/documentStore");
  const readerDocument: Document = {
    id: context.documentId,
    title: context.metadata.title,
    filePath: epubFixture ? "reader-fixture.epub" : pdfFixture ? "reader-fixture.pdf" : "reader-fixture.txt",
    fileType: epubFixture ? "epub" : pdfFixture ? "pdf" : "other",
    content: context.content,
    tags: [],
    dateAdded: "2026-01-01",
    dateModified: "2026-01-01",
    extractCount: 0,
    learningItemCount: 0,
    priorityRating: 0,
    prioritySlider: 0,
    priorityScore: 0,
    isArchived: false,
    isFavorite: false,
    ...(params.has("figure-excluded") ? { metadata: { isAiExcluded: true } } : {}),
    ...(params.has("figure-local") ? { metadata: { isLocalOnly: true } } : {}),
  };
  if (epubFixture || pdfFixture) {
    const { makeBook, makePdf, first } = await import("./fixtures/study-reading-sources");
    const bookUrl = URL.createObjectURL(new Blob([Uint8Array.from(await makeBook())], { type: "application/epub+zip" }));
    const pdf = pdfFixture
      ? params.has("external-pdf")
        ? new Uint8Array(await (await fetch("/__fixture__/external-selection.pdf")).arrayBuffer())
        : makePdf(false, 2, params.has("mixed-pdf"))
      : null;
    const callbacks = new Map<number, (event: unknown) => void>();
    const figureEvents = new Map<number, { event: string; handler: number }>();
    let callbackId = 0;
    let listenerId = 0;
    const sendFigureEvent = (event: string, payload: Record<string, unknown>) => {
      for (const [id, entry] of figureEvents) {
        if (entry.event === event) callbacks.get(entry.handler)?.({ event, id, payload });
      }
    };
    const selectionVisualFixture = params.has("selection-visual-review");
    const selectionPlan = params.has("selection-plan");
    const visualRequests: Array<{ messages: unknown; model?: unknown; provider?: string; image?: unknown }> = [];
    Reflect.set(window, "readerVisualRequests", visualRequests);
    if (params.has("pdf-figure") && !params.has("figure-chatgpt-plan")) {
      // Legacy keyed fixtures start with their cloud permission already granted.
      // The plan fixture deliberately tests the real inline confirmation UI.
      const { setCloudAiDisclosurePresenter } = await import("../lib/privacy/cloudAiDisclosure");
      setCloudAiDisclosurePresenter(async () => true);
    }
    if (selectionVisualFixture) {
      const { setCloudAiDisclosurePresenter } = await import("../lib/privacy/cloudAiDisclosure");
      const { defaultCloudAiDisclosurePresenter } = await import("../lib/privacy/cloudAiDisclosureUi");
      setCloudAiDisclosurePresenter(defaultCloudAiDisclosurePresenter);
    }
    let localRequest: { id: string; complete: () => void } | null = null;
    if (params.has("figure-local-stream") || selectionVisualFixture) {
      Object.defineProperty(window, "__TAURI_EVENT_PLUGIN_INTERNALS__", {
        value: { unregisterListener: (_event: string, id: number) => figureEvents.delete(id) },
      });
      window.addEventListener("fixture-complete-local-figure", () => {
        if (!localRequest) return;
        const requestId = localRequest.id;
        sendFigureEvent("llm:stream:chunk", { requestId, content: JSON.stringify({
          summary: "Local model finished the explanation.",
          callouts: [{ x: 0.3, y: 0.4, label: "Local target", evidence: "A rectangle", explanation: "It marks the target." }],
        }) });
        sendFigureEvent("llm:stream:done", { requestId, finishReason: "stop" });
        localRequest.complete();
        localRequest = null;
      });
    }
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      configurable: true,
      value: {
        transformCallback: (callback: (event: unknown) => void) => {
          callbacks.set(++callbackId, callback);
          return callbackId;
        },
        invoke: async (command: string, input?: Record<string, unknown>) => {
          if (params.has("figure-local-stream") || selectionVisualFixture) {
            if (command === "plugin:event|listen") {
              figureEvents.set(++listenerId, { event: String(input?.event), handler: Number(input?.handler) });
              return listenerId;
            }
            if (command === "plugin:event|unlisten") return;
            if (command === "llm_stream_chat" && input?.ollamaFigureJson === true) {
              return new Promise<void>((complete) => {
                localRequest = { id: String(input?.requestId), complete };
                window.dispatchEvent(new CustomEvent("fixture-figure-model", { detail: input }));
              });
            }
            if (command === "llm_cancel_stream" && localRequest?.id === input?.requestId) {
              const request = localRequest!;
              sendFigureEvent("llm:stream:error", { requestId: request.id, error: "Cancelled", code: "cancelled" });
              document.documentElement.dataset.figureCancelled = "true";
              request.complete();
              localRequest = null;
              return true;
            }
          }
          if ((selectionVisualFixture || params.has("pdf-figure")) && command === "llm_authorize_dispatch") return "fixture-dispatch-ticket";
          if (params.has("figure-chatgpt-plan") && command === "chatgpt_plan_complete") {
            window.dispatchEvent(new CustomEvent("fixture-figure-model", { detail: {
              ...input, provider: "chatgpt-plan",
            } }));
            if (params.has("figure-plan-quota")) throw {
              code: "plan_limit", status: 429, provider_code: "usage_limit_reached",
              message: "A raw upstream message should not be displayed.",
            };
            return { text: JSON.stringify({ summary: "ChatGPT explained the selected crop.", callouts: [] }) };
          }
          if (selectionVisualFixture && selectionPlan && command === "chatgpt_plan_complete") {
            const messages = input?.messages;
            const review = !!input?.reviewImage;
            visualRequests.push({ messages, model: input?.model, provider: "chatgpt-plan", image: input?.reviewImage });
            const text = review
              ? JSON.stringify({ verdict: "pass", answerAccurate: true, issues: [] })
              : JSON.stringify(messages).includes("Highlighted text:")
                ? 'The marker provides a schematic representation.\n\n```plethora-3d\n{"scene":{"title":"Marker","objects":[{"id":"ball","kind":"sphere"}]}}\n```'
                : "Quorum explained by the selected plan.";
            const emit = () => {
              const events = input?.events as { onmessage: (text: string) => void };
              if (input?.streamDeltas) events.onmessage(text);
              return { text };
            };
            if (review) return new Promise(resolve => {
              window.addEventListener("fixture-approve-diagram", () => resolve(emit()), { once: true });
            });
            return emit();
          }
          if (selectionVisualFixture && command === "llm_stream_chat") {
            const messages = input?.messages;
            visualRequests.push({ messages, provider: "api-key" });
            const requestId = String(input?.requestId);
            const review = JSON.stringify(messages).includes("independent scientific accuracy reviewer");
            const out = review
              ? JSON.stringify({ verdict: "pass", answerAccurate: true, issues: [] })
              : 'The marker provides a schematic representation.\n\n```plethora-3d\n{"scene":{"title":"Marker","objects":[{"id":"ball","kind":"sphere"}]}}\n```';
            const complete = () => {
              sendFigureEvent("llm:stream:chunk", { requestId, content: out });
              sendFigureEvent("llm:stream:done", { requestId, finishReason: "stop" });
            };
            if (review) return new Promise<void>(resolve => {
              window.addEventListener("fixture-approve-diagram", () => {
                complete();
                resolve();
              }, { once: true });
            });
            complete();
            return;
          }
          if (command === "llm_chat" && params.has("pdf-figure") && JSON.stringify(input?.messages ?? []).includes("Explain this original PDF figure")) {
            window.dispatchEvent(new CustomEvent("fixture-figure-model", { detail: input }));
            if (params.has("figure-partial-reply")) return {
              content: "Here is the explanation:\n" + "```json\n" +
                JSON.stringify({ summary: "The two panels compare receptor binding.", callouts: [{ x: 9, y: 0.5 }] }) +
                "\n```",
            };
            if (params.has("figure-truncated")) return { content: '{"summary":', finishReason: "length" };
            if (params.has("figure-invalid")) return { content: '<svg onload="alert(1)"></svg>' };
            return { content: JSON.stringify({
              summary: "The darker shape identifies the selected feature.",
              callouts: [{ x: 0.25, y: 0.5, label: "Visible feature", evidence: "Dark shape", explanation: "It distinguishes this part of the figure." }],
            }) };
          }
          if (command === "llm_chat" && practiceFixture) {
            window.dispatchEvent(new CustomEvent("fixture-passage-model", { detail: input?.messages }));
            const messages = JSON.stringify(input?.messages);
            if (messages.includes('learner reasoning') && messages.includes('reasoningQuote')) {
              if (params.has("reasoning-unavailable")) return { content: '{}' };
              const privacyAssumption = messages.includes('anonymous voting makes overlap optional');
              return { content: JSON.stringify({
                reasoningQuote: privacyAssumption ? 'anonymous voting makes overlap optional' : 'a voter can only join one group',
                feedback: privacyAssumption
                  ? 'Anonymity hides voter identities but does not change how many distinct people can fill the groups.'
                  : 'The two groups are hypothetical selections; a voter can belong to both.',
                transfer: {
                  prompt: privacyAssumption
                    ? 'Seven voters use secret ballots. Can two sets of four yes-voters be disjoint?'
                    : 'From seven volunteers, two independent committees each choose four. Can they avoid sharing a volunteer?',
                  options: ['Yes', 'No', 'Only if all vote yes'], correct: 1,
                  feedback: 'Two disjoint sets of four need eight distinct people.',
                },
              }) };
            }
            return { content: JSON.stringify({
              title: "Intersecting voting groups", sourceIndex: 0, quote: first,
              question: { prompt: "Can two majorities of five voters avoid sharing a member?",
                options: ["Yes, always", "No, not if both have three voters", "Only if the voting is anonymous"],
                correct: 1, feedback: "Three plus three exceeds the total of five voters, so someone must be counted in both groups.",
                choiceFeedback: ["Compare the sum of the two group sizes with the total.", "Good.", "Names do not change how many voters are available."] },
              transfer: { prompt: "There are nine voters. Can two groups of five be disjoint?",
                options: ["Yes", "Only on a tie", "No"], correct: 2,
                feedback: "Two disjoint groups of five would require ten distinct voters." },
              hints: [{ text: "Try allocating different people to each group." }],
            }) };
          }
          if (pdf && command === "read_document_file") return pdf.buffer.slice(0);
          if (pdf && command === "get_pdf_document_source_info") {
            return { documentId: readerDocument.id, size: pdf.length, identity: "fixture", fingerprint: "fixture", maxChunkSize: 65536 };
          }
          if (pdf && command === "read_pdf_document_range") {
            return pdf.slice(Number(input?.offset), Number(input?.offset) + Number(input?.length)).buffer;
          }
          if (command === "set_epub_menu_region") {
            document.body.dataset.epubMenuRegion = JSON.stringify(input?.rect ?? null);
            return;
          }
          if (command === "get_epub_stream_url") return bookUrl;
          if (command === "get_document") {
            if (params.has("figure-freshly-excluded") && document.querySelector("dialog[open]")?.textContent?.includes("Explain PDF figure")) {
              return { ...readerDocument, metadata: { isAiExcluded: true } };
            }
            return readerDocument;
          }
          if (command === "find_session_by_document_id" || command === "get_document_position" || command === "get_reading_stop_context") return null;
          return [];
        },
      },
    });
  }
  useDocumentStore.setState({ documents: [readerDocument] });
}
document.documentElement.style.fontSize = params.has("zoom") ? "200%" : "100%";
localStorage.removeItem("assistant-panel-conversations-v1");
if (params.has("scroll")) {
  localStorage.setItem("assistant-panel-conversations-v1", JSON.stringify({
    "controls-fixture": {
      messages: Array.from({ length: 24 }, (_, index) => ({ id: `fixture-${index}`, role: "assistant", content: `Message ${index}. ${"Reading position matters. ".repeat(8)}`, timestamp: index + 1 })),
      input: "", updatedAt: 1,
    },
  }));
}
if (pickerFixture) localStorage.setItem("assistant-llm-provider", params.get("active") ?? "deepseek");
useSettingsStore.setState(({ settings }) => ({ settings: {
  ...settings,
  general: { ...settings.general, language: locale },
  features: { ...settings.features, aiAgent: true },
  ...(params.has("selection-visual-review") ? { ai: {
    ...settings.ai, strictLocalOnly: false, spatial: {
      ...settings.ai.spatial, localOnly: false, enabled: true, hostedReview: true,
      reviewMode: "strict", critic: JSON.stringify(["fixture", "gpt-4o"]),
    },
  } } : {}),
} }));
useLLMProvidersStore.setState({ providers: [{
  id: "fixture", provider: "openai", name: "OpenAI", model: "gpt-4o",
  apiKey: "fixture-never-submitted", enabled: true, temperature: 0.7, maxTokens: 1024,
}] });
if (params.has("selection-plan")) {
  useLLMProvidersStore.setState(state => ({
    defaultProviderId: "reader-plan",
    defaultSubscription: "chatgpt-plan",
    diagramSubscription: "chatgpt-plan",
    diagramSubscriptionModel: "fixture-luna",
    providers: [
      ...state.providers.map(row => ({ ...row, enabled: false })),
      { id: "reader-plan", provider: "chatgpt-plan", name: "ChatGPT", model: "fixture-luna",
        diagramReviewModel: "fixture-luna", apiKey: "", enabled: true, temperature: 0.1, maxTokens: 4096 },
    ],
  }));
}
if (params.has("figure-chatgpt-plan")) {
  useLLMProvidersStore.setState({
    providers: [{
      id: "figure-chatgpt", provider: "chatgpt-plan", name: "ChatGPT plan", model: "fixture-vision",
      apiKey: "", enabled: true, temperature: 0.2, maxTokens: 3000,
    }],
    defaultProviderId: "figure-chatgpt",
    defaultSubscription: "chatgpt-plan",
  });
}
const openRouterFigureModel = params.get("figure-openrouter-model");
if (openRouterFigureModel) {
  useLLMProvidersStore.setState({ providers: [{
    id: "figure-openrouter", provider: "openrouter", name: "OpenRouter", model: openRouterFigureModel,
    apiKey: "fixture-never-submitted", enabled: true, temperature: 0.2, maxTokens: 3000,
  }] });
}
if (params.has("figure-local-stream")) {
  useLLMProvidersStore.setState({ providers: [{
    id: "figure-ollama", provider: "ollama", name: "Ollama", model: "lfm3-vl:latest",
    apiKey: "", enabled: true, temperature: 0.2, maxTokens: 3000,
  }] });
}
if (params.has("figure-unsupported")) {
  useLLMProvidersStore.setState({ providers: [{ id: "text-only", provider: "deepseek", name: "DeepSeek", model: "deepseek-chat",
    apiKey: "fixture-never-submitted", enabled: true, temperature: 0.2, maxTokens: 1024 }] });
}
if (pickerFixture) {
  useLLMProvidersStore.setState({ providers: [
    { id: "openai", provider: "openai", name: "OpenAI", model: "gpt-4o", apiKey: "fixture", enabled: true, temperature: 0.7, maxTokens: 1024 },
    { id: "ollama", provider: "ollama", name: "Ollama", model: "llama3.2:latest", apiKey: "", enabled: true, temperature: 0.7, maxTokens: 1024 },
    { id: "openrouter", provider: "openrouter", name: "OpenRouter", model: "openrouter/free", apiKey: "fixture", enabled: true, temperature: 0.7, maxTokens: 1024 },
    { id: "deepseek", provider: "deepseek", name: "DeepSeek", model: "deepseek-chat", apiKey: "fixture", enabled: true, temperature: 0.7, maxTokens: 1024 },
  ] });
}
await loadLocale(locale);

declare global {
  interface Window {
    assistantControlsFixture: { openAgent: () => void; back: () => boolean; switchDocument?: () => void; closeAssistant?: () => void };
  }
}
window.assistantControlsFixture = { openAgent: () => { requestLearningAgentMode(); }, back: () => requestOverlayBack() };

function QueueReadingDock() {
  const [state, setState] = useState(initial);
  const calendar = readerCalendar();
  const committed = useRef<unknown[]>([]);
  return <div data-reading-controls-dock className="absolute inset-x-0 bottom-0 z-20 border-t bg-background">
    <ReadingStopActions calendar={calendar} state={state} standardRevisitDays={7}
      commit={async (requestId, action) => {
        committed.current.push(action);
        document.body.dataset.queueReadingCommits = JSON.stringify(committed.current);
        const next = decide(state, action, calendar, [String(committed.current.length), "fixture", requestId]);
        setState(next);
        return { state: next, requestId };
      }} undo={async requestId => ({ state, requestId })} onCommitted={() => {}} />
  </div>;
}

function Harness() {
  const [open, setOpen] = useState(true);
  const [otherDocument, setOtherDocument] = useState(false);
  useEffect(() => {
    window.assistantControlsFixture.switchDocument = () => setOtherDocument(value => !value);
    window.assistantControlsFixture.closeAssistant = () => setOpen(false);
    return () => {
      delete window.assistantControlsFixture.switchDocument;
      delete window.assistantControlsFixture.closeAssistant;
    };
  }, []);
  const [partial, setPartial] = useState(params.has("partial"));
  const [readerSelection, setReaderSelection] = useState("");
  const readerClearSelectionRef = useRef<() => void>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useDialogFocus(mobile && open, () => setOpen(false), closeRef, { priority: 60, global: true, containFocus: !partial });
  const viewportHeight = "var(--harness-viewport-height, 100dvh)";
  const available = keyboard ? `calc(${viewportHeight} - 280px)` : viewportHeight;
  if (!open) return <p>Assistant closed</p>;
  if (EmbeddedQueueReader) return <main className="fixed inset-0 flex">
    <div className="relative min-w-0 flex-1">
      <EmbeddedQueueReader documentId={context.documentId} openedFrom="queue" embedded
        hideRatingOrbs readingStopSession={null} extractPostCreateBehavior="stay-in-reader" />
      <QueueReadingDock />
    </div>
    <aside className="w-[300px] border-l"><AssistantPanel context={context} /></aside>
  </main>;
  if (practiceFixture && Reader) return <div className="fixed inset-0">
    <Reader documentId={context.documentId} embedded />
  </div>;
  return <div style={{ minHeight: viewportHeight }} className="flex flex-col bg-background text-foreground">
    {Reader && <div className="fixed inset-y-0 left-0 w-1/2">
      <Reader documentId={context.documentId} clearSelectionRef={readerClearSelectionRef} onSelectionChange={setReaderSelection} embedded />
    </div>}
    {pickerFixture && <div data-harness-reader className="fixed inset-y-0 w-1/2 overflow-auto" style={{ [position === "right" ? "left" : "right"]: 0 }}>
      {Array.from({ length: 40 }, (_, index) => <p key={index} className="p-4">{context.content}</p>)}
    </div>}
    <div style={{ height: available }} className="flex min-h-0 flex-col justify-end">
      <aside
        ref={sheetRef}
        data-harness-sheet
        style={{
          height: partial ? "60%" : "100%",
          width: mobile ? "100%" : Number(params.get("width") ?? 420),
          maxWidth: "100%",
          marginLeft: position === "right" ? "auto" : undefined,
        }}
        className="min-h-0 overflow-hidden"
      >
        <AssistantPanel context={otherDocument ? { ...context, documentId: "controls-other" } : Reader ? { ...context, selection: readerSelection } : context}
          onClearSelection={() => readerClearSelectionRef.current?.()}
          position={position} fillContainer appendContextMessages={false}
          conversationKey={otherDocument ? "controls-other" : "controls-fixture"}
          mobilePresentation={mobile ? { visible: true, actionsSuppressed: keyboard, sheet: {
            detent: partial ? "partial" : "expanded", hasPartial: true,
            onClose: () => setOpen(false), onToggleDetent: () => setPartial((value) => !value), closeRef,
            source: { title: context.metadata.title, removed: false, onToggle: () => {} },
          } } : undefined}
        />
      </aside>
    </div>
    {keyboard && <div data-harness-keyboard className="flex h-[280px] items-center justify-center bg-muted text-muted-foreground">Keyboard viewport fixture</div>}
  </div>;
}

createRoot(document.getElementById("root")!).render(<ThemeProvider defaultTheme={theme}><Harness /><Modal /></ThemeProvider>);
