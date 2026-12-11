import { useState } from "react";
import { createRoot } from "react-dom/client";
import annotationsUrl from "../../../src-tauri/tests/fixtures/pdf-baseline/native-annotations.pdf?url";
import formsUrl from "../../../src-tauri/tests/fixtures/pdf-baseline/form-widgets.pdf?url";
import { TabContent, useIsActiveTab } from "../../components/common/Tabs/TabContent";
import type { Tab } from "../../stores/tabsStore";
import { PDFViewer } from "../../components/viewer/PDFViewer";
import { ThemeProvider } from "../../contexts/ThemeContext";
import "../../index.css";

const params = new URLSearchParams(location.search);
const pdfUrl = params.has("form") ? formsUrl : annotationsUrl;

function NativeAnnotationsHarness() {
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(params.has("tab-return") ? 2.83 : 1);
  const isReaderActive = useIsActiveTab();

  return (
    <main className="h-dvh overflow-hidden bg-background text-foreground">
      <PDFViewer
        documentId="native-annotations-fixture"
        fileUrl={pdfUrl}
        pageNumber={page}
        onPageChange={setPage}
        scale={scale}
        onScaleChange={setScale}
        zoomMode="custom"
        isReaderActive={isReaderActive}
        parentOwnsRestoration
      />
    </main>
  );
}

function SettingsStub() {
  return <p>AI provider settings fixture</p>;
}
const returnTabs: Tab[] = [
  { id: "test-pdf-reader", title: "Original PDF", type: "document-viewer", content: NativeAnnotationsHarness, icon: null, closable: true },
  { id: "test-settings", title: "Settings", type: "settings", content: SettingsStub, icon: null, closable: true },
];
function TabReturnHarness() {
  const [active, setActive] = useState(returnTabs[0].id);
  return <div className="flex h-dvh flex-col">
    <nav>{returnTabs.map((tab) => <button key={tab.id} onClick={() => setActive(tab.id)}>{tab.title}</button>)}</nav>
    <div className="min-h-0 flex-1"><TabContent tabs={returnTabs} activeTabId={active} /></div>
  </div>;
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    {params.has("tab-return") ? <TabReturnHarness /> : <NativeAnnotationsHarness />}
  </ThemeProvider>,
);
