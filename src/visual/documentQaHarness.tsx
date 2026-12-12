import { INLINE_VISUAL_INSTRUCTION } from "../lib/ai/assistant/inlineVisuals";
/** Development-only fixture: all documents and saved answers below are synthetic. */
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import { ThemeProvider, useTheme } from "../contexts/ThemeContext";
import { PresentationProvider } from "../contexts/PresentationContext";
import { DocumentQATab } from "../components/tabs/DocumentQATab";
import { createSession, saveSessions, setActiveSessionId } from "../components/tabs/documentQaSessions";
import { useDocumentQAStore } from "../stores/documentQAStore";
import { useDocumentStore } from "../stores/documentStore";
import { useTabsStore } from "../stores/tabsStore";
import { useCollectionStore } from "../stores/collectionStore";
import { createDocument as seedDocument } from "../lib/database";
import type { Document } from "../types/document";
import { useLibraryAskHandoffStore } from "../commandPalette/libraryAskHandoff";

// Match the application's default UI-font setup; the fixture does not run main.tsx.
const fontPin = document.createElement("style");
fontPin.textContent = ':root { --font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif !important; }';
document.head.appendChild(fontPin);

const passage = "Retrieval practice strengthens long-term retention by requiring learners to reconstruct an idea from memory.";
const passageTwo = "Spacing learning over time improves retention, particularly when retrieval requires effort.";
const params = new URLSearchParams(location.search);
const outlinePassage = [
  "# Part One",
  "Part one introduces memory.",
  "## Chapter 1",
  "Darwin's peacock argument lives in this chapter body.",
  "### Section 1.1",
  "A nested subsection about sexual selection.",
  "# Part Two",
  "Part two covers cultural evolution.",
].join("\n\n");
const docs = [
  { id: "qa-fixture-memory", title: "How We Learn: Memory and Attention", content: passage },
  { id: "qa-fixture-spacing", title: "Spacing, Retrieval, and the Science of Remembering", content: passageTwo },
  ...(params.has("sectionPicker")
    ? [{ id: "qa-fixture-outline", title: "The Moral Animal", content: outlinePassage }]
    : []),
].map((doc) => ({ ...doc, filePath: `/fixture/${doc.id}.md`, fileType: "markdown", tags: [], dateModified: "2026-10-15", collectionId: "qa-fixture" })) as Document[];
await Promise.all(docs.map((doc) => seedDocument({ id: doc.id, title: doc.title, file_type: doc.fileType, file_path: doc.filePath, content: doc.content })));
useCollectionStore.setState({ activeCollectionId: "qa-fixture", collections: [] });

function seed(scenario: string, reply?: { question: string; answer: string }) {
  useDocumentQAStore.setState({ messages: [], isProcessing: false });
  useLibraryAskHandoffStore.getState().consumeAsk();
  useDocumentStore.setState({ documents: scenario === "empty-library" ? [] : docs, currentDocument: null, hasCompletedFirstLoad: true });
  const past = createSession({ title: "Memory and attention", selectedDocumentId: docs[0].id, documentName: docs[0].title,
    draft: { text: "How does attention affect recall?", sections: [] }, messages: [] });
  const active = createSession({ selectedDocumentId: scenario === "missing-source" ? "deleted-document" : scenario === "section-picker" ? "qa-fixture-outline" : "",
    messages: reply ? [
      { id: "fixture-live-question", role: "user", content: reply.question, timestamp: 1792022400000 },
      { id: "fixture-live-answer", role: "assistant", content: reply.answer, timestamp: 1792022401000 },
    ] : scenario === "compound-structure" ? [
      { id:"fixture-aspirin-question",role:"user",content:"What does aspirin look like?",timestamp:1792022400000 },
      { id:"fixture-aspirin-answer",role:"assistant",content:[
        "Aspirin is acetylsalicylic acid.",
        "```plethora-visual", '{"kind":"molecule","molecule":"aspirin"}', "```",
      ].join("\n"),timestamp:1792022401000 },
    ] : scenario === "incline-direction" ? [
      {id:"fixture-left-question",role:"user",content:"If I let go of a block on a smooth 30° ramp rising to the left, which way does it accelerate?",timestamp:1792022400000},
      {id:"fixture-left-reply",role:"assistant",content:"It accelerates down the slope, toward the right.",timestamp:1792022400500},
      {id:"fixture-left-followup",role:"user",content:"Yeah, but show me.",timestamp:1792022401000},
      {id:"fixture-left-figure",role:"assistant",content:[
        "Since the **ramp rises to the left**, the block slides **down the ramp to the right**.",
        "```plethora-visual", '{"kind":"incline","angle":30,"forces":"both"}', "```",
      ].join("\n"),timestamp:1792022401500},
    ] : scenario === "math-superscripts" ? [
      {id:"fixture-ramp",role:"assistant",content:String.raw`The supplies cost $12.50 + $7.25 = $19.75.

For a \(30^\circ\) incline:

\[
a = g\sin 30^\circ = 0.5g \approx 4.9\ \text{m/s}^2
\]

\[
\vec a = (-4.24,\ -2.45)\ \text{m/s}^2
\]`,timestamp:1792022401000},
    ] : scenario === "conversation" ? [
      { id: "fixture-question", role: "user", content: "How do retrieval practice and spacing work together?", timestamp: 1792022400000 },
      { id: "fixture-answer", role: "assistant", content: "Retrieval practice asks you to reconstruct an idea rather than reread it. Spacing makes that reconstruction more effortful by allowing time to pass. Together, they help make knowledge easier to recall later. [1] [2]\n\nA useful routine is to close the source, explain the idea in your own words, then return to it after a delay.", timestamp: 1792022401000,
        submittedScope: { label: "Whole Library", documentIds: docs.map((doc) => doc.id), webSearch: false },
        evidence: { level: "supported", mode: "semantic", retrievalOnly: false, documentCount: 2 },
        citations: docs.map((doc, index) => ({ documentId: doc.id, documentTitle: doc.title, chunkIndex: 0, chunkText: doc.content!, score: 1, citationNumber: index + 1 })),
      },
    ] : [],
  });
  saveSessions([active, past]); setActiveSessionId(active.id);
}
seed(params.has("compound-structure") ? "compound-structure" : params.has("incline-direction") ? "incline-direction" : params.has("math-superscripts") ? "math-superscripts" : params.has("sectionPicker") ? "section-picker" : "start");

function Harness() {
  const { themes, setTheme } = useTheme();
  const [version, setVersion] = useState(0);
  const pendingTheme = useRef("obsidian-noir");
  useEffect(() => { if (themes.some((theme) => theme.id === pendingTheme.current)) setTheme(pendingTheme.current); }, [themes, setTheme]);
  window.qaHarness = {
    diagramInstruction: () => INLINE_VISUAL_INSTRUCTION,
    replayDiagramAnswer: (reply) => { seed("diagram-baseline", reply); setVersion((value) => value + 1); },
    scenario: (name) => { seed(name); setVersion((value) => value + 1); },
    setTheme: (name) => { pendingTheme.current = name; setTheme(name); },
    openedTabs: () => useTabsStore.getState().tabs.map((tab) => ({ type: tab.type, data: tab.data })),
  };
  return <main style={{ height: "100dvh" }}><DocumentQATab key={version} /></main>;
}

declare global {
  interface Window { qaHarness: {
    diagramInstruction: () => string;
    replayDiagramAnswer: (reply: { question: string; answer: string }) => void;
    scenario: (name: string) => void; setTheme: (name: string) => void;
    openedTabs: () => { type: string; data?: Record<string, unknown> }[];
  }; }
}
createRoot(document.getElementById("root")!).render(<ThemeProvider defaultTheme="obsidian-noir"><PresentationProvider><Harness /></PresentationProvider></ThemeProvider>);
