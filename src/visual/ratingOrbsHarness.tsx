import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { CheckCircle, Info } from "@phosphor-icons/react";
import "../index.css";
import "../styles/mobile.css";
import { ThemeProvider, useTheme } from "../contexts/ThemeContext";
import { PresentationProvider } from "../contexts/PresentationContext";
import { AdaptiveAppScaffold } from "../components/layout/AdaptiveAppScaffold";
import { BottomControlsGeometryProvider } from "../components/mobile/BottomControlsGeometry";
import { MobileAssistantContextProvider } from "../components/assistant/mobile/MobileAssistantContext";
import { MobileAssistantHost } from "../components/assistant/mobile/MobileAssistantHost";
import { ScrollOverlayControls } from "../components/queue/ScrollOverlayControls";
import { RatingOrb } from "../components/review/RatingOrb";
import { ExtractScrollItem } from "../components/review/ExtractScrollItem";
import type { Extract } from "../api/extracts";

const extract: Extract = {
  id: "extract-review-demo",
  document_id: "extract-review-source",
  content: "The probability wave describes the possible outcomes of a measurement. ".repeat(12),
  date_created: "2026-11-01T00:00:00Z",
  date_modified: "2026-11-01T00:00:00Z",
  review_count: 1,
  reps: 1,
  progressive_disclosure_level: 0,
  max_disclosure_level: 0,
  tags: [],
};

declare global {
  interface Window {
    ratingHarness: {
      setMobile: (value: boolean) => void;
      setFullscreen: (value: boolean) => void;
      setNewDocument: (value: boolean) => void;
      setRating: (value: boolean) => void;
      setEdge: (value: "left" | "right" | "top" | "bottom") => void;
      setTheme: (value: string) => void;
      themes: string[];
      setItem: (value: string) => void;
      setVisible: (value: boolean) => void;
      setLong: (value: boolean) => void;
      setNeural: (value: boolean) => void;
    };
  }
}

function ExtractReviewFixture({ mobile, rating, setFooter, setLastAction }: {
  mobile: boolean;
  rating: boolean;
  setFooter: (footer: HTMLDivElement | null) => void;
  setLastAction: (action: string) => void;
}) {
  return (
    <main className={mobile ? "mobile-main-content" : "h-full"}>
      <ExtractScrollItem
        extract={extract}
        documentTitle="A guide to measurement"
        parentContent={`Introduction\n\n${extract.content}\n\nFurther reading`}
        onRate={grade => setLastAction(`grade:${grade}`)}
        isRating={rating}
        mobileRatingFooterRef={setFooter}
        onCreateCloze={(text, range) => setLastAction(`cloze:${text}:${range.join(",")}`)}
        onCreateQA={() => setLastAction("qa")}
        onCreateFlashcard={() => setLastAction("flashcard")}
      />
    </main>
  );
}

function Harness() {
  const params = new URLSearchParams(location.search);
  const priorityEnabled = params.has("priority");
  const extractReview = params.has("extract-review");
  const navRef = useRef<HTMLElement>(null);
  const [edge, setEdge] = useState<"left" | "right" | "top" | "bottom">("bottom");
  const [mobile, setMobile] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [newDocument, setNewDocument] = useState(false);
  const [rating, setRating] = useState(false);
  const [lastAction, setLastAction] = useState("none");
  const [mobileRatingFooter, setMobileRatingFooter] = useState<HTMLDivElement | null>(null);
  const [item, setItem] = useState("document:1");
  const [visible, setVisible] = useState(true);
  const [long, setLong] = useState(false);
  const [neural, setNeural] = useState(false);
  const [priority, setPriority] = useState(50);
  const itemType = item.split(":")[0];
  const { theme, themes, setTheme } = useTheme();
  window.ratingHarness = { setMobile, setFullscreen, setNewDocument, setRating, setEdge, setTheme, themes: themes.map(t => t.id), setItem, setVisible, setLong, setNeural };
  return <MobileAssistantContextProvider><BottomControlsGeometryProvider>
    <AdaptiveAppScaffold mobile={mobile} fullscreen={fullscreen}>
      {extractReview ? (
        <>
          <ExtractReviewFixture mobile={mobile} rating={rating} setFooter={setMobileRatingFooter} setLastAction={setLastAction} />
          <output className="sr-only" id="last-action">{lastAction}</output>
        </>
      ) : <main className="mobile-main-content p-8 text-on-surface" style={{ background: "var(--color-background)", overflowY: "auto" }}>
        <article style={{ maxWidth: 680, marginInline: "auto", fontFamily: "Georgia, serif", fontSize: "1.25rem", lineHeight: 1.7 }}>
          <h1>Reading and remembering</h1>
          {Array.from({ length: 12 }, (_, i) => <p key={i}>Reading gives an idea room to grow. Revisiting a passage lets us notice its structure, connect it to earlier knowledge, and decide what deserves another look.</p>)}
        </article>
        <output id="last-action">{lastAction}</output><output id="active-theme">{theme.id}</output>
        <div style={{ position: "absolute", top: 160, left: 16 }}><RatingOrb action="good" title="Inline Good"><CheckCircle /></RatingOrb></div>
      </main>}
      {mobile && <nav ref={navRef} className={`mobile-bottom-nav ${fullscreen ? "hidden" : ""}`} aria-hidden={fullscreen}>
        {["Dashboard", "Queue", "Review", "Documents", "Settings", "More"].map(label => <button key={label} style={{ minHeight: 56, fontSize: 11 }} onClick={() => setLastAction(label)}>{label}</button>)}
      </nav>}
      <ScrollOverlayControls showControls={visible} showRatingControls isMobile={mobile} currentIndex={0} totalItems={210}
        itemType={extractReview ? "extract" : priorityEnabled ? itemType : "document"} itemTitle="Reading and remembering" isNewDocument={newDocument} isRating={rating}
        mobileRatingFooter={mobileRatingFooter}
        itemDocumentId={priorityEnabled ? "shared-parent" : undefined} itemId={item}
        prioritySlider={priorityEnabled && ["document", "extract"].includes(itemType) ? priority : undefined}
        onPriorityChange={priorityEnabled ? async value => { setPriority(value); setLastAction(`priority:${value}`); } : undefined}
        isNeuralMode={neural} neuralRemaining={12345} onExitNeural={() => setLastAction("neural-exit")}
        labels={long ? { priorityNormal: "Normale Lesepriorität für dieses Dokument", priorityLowest: "Sehr niedrige Lesepriorität", priorityLow: "Niedrige Lesepriorität", priorityHigh: "Hohe Lesepriorität", priorityHighest: "Höchste Lesepriorität", reviewMode: "Neuronale Wiederholung verwandter Inhalte", exitNeural: "Wiederholung verlassen" } : undefined}
        detailsButton={priorityEnabled ? <button className="min-h-11 min-w-11 rounded-lg bg-black/40 text-white flex items-center justify-center" aria-label="Item details" onClick={() => setLastAction("details")}><Info size={20} /></button> : undefined}
        scrollViewMode="document" ratingOrbsPosition={edge} onUpdateRatingOrbsPosition={setEdge}
        onExit={() => setLastAction("exit")} onShowSettings={() => {}} onShowRssSettings={() => {}} onSetScrollViewMode={mode => setLastAction(`mode:${mode}`)} onOpenExtractDialog={() => setLastAction("extract")}
        onRate={grade => setLastAction(`grade:${grade}`)} onDismiss={() => setLastAction("dismiss")}
        onGoToNext={() => setLastAction("next")} onGoToPrevious={() => setLastAction("previous")} />
      {mobile && <MobileAssistantHost navRef={navRef} fullscreen={fullscreen} />}
    </AdaptiveAppScaffold>
  </BottomControlsGeometryProvider></MobileAssistantContextProvider>;
}

createRoot(document.getElementById("root")!).render(<ThemeProvider><PresentationProvider><Harness /></PresentationProvider></ThemeProvider>);
