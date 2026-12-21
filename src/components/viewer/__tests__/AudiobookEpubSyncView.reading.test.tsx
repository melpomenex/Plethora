// @vitest-environment jsdom
import { useImperativeHandle, type Ref } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudiobookEpubSyncView } from "../AudiobookEpubSyncView";

const h = vi.hoisted(() => ({
  activate: true,
  mobile: false,
  session: true,
  failed: false,
  commit: vi.fn(),
  refresh: vi.fn(),
  priority: vi.fn(),
  updateDocument: vi.fn(),
  stream: vi.fn(),
  readFile: vi.fn(),
  parseChapters: vi.fn(),
  getReadingSession: vi.fn(),
  cfi: "epubcfi(/6/4!/4/8)",
  resume: "epubcfi(/6/2!/4/2)",
  docs: [
    { id: "audio-doc", title: "Test audiobook", filePath: "/fixtures/book.m4b" },
    { id: "epub-doc", title: "Test ebook", filePath: "/fixtures/book.epub" },
  ],
}));

vi.mock("../../../stores/documentStore", () => ({
  useDocumentStore: (pick: (state: unknown) => unknown) => pick({ documents: h.docs, updateDocument: h.updateDocument }),
}));
vi.mock("../../../stores/useTranscriptionStore", () => {
  const state = { activeSegments: [], activeTranscriptBookId: null };
  return { useTranscriptionStore: (pick: (state: unknown) => unknown) => pick(state) };
});
vi.mock("../../../hooks/useMobileShell", () => ({ useMobileShell: () => h.mobile }));
vi.mock("../../common/Tabs", () => ({ useIsActiveTab: () => h.activate }));
vi.mock("../../documents/usePriorityPopup", () => ({ usePriorityPopup: () => ({ open: h.priority }) }));
vi.mock("../../../lib/readingContinuation/useReaderStopSession", () => ({
  useReaderStopSession: (id: string) => {
    h.getReadingSession(id);
    return {
      session: h.session ? { initialJump: { kind: "epub", cfi: h.resume }, commit: h.commit } : null,
      failed: h.failed,
      refresh: h.refresh,
    };
  },
}));
vi.mock("../ReadingStopActions", () => ({
  ReadingStopActions: ({ compact, commit, onOpenPriority }: {
    compact: boolean;
    commit: (request: unknown, action: unknown) => unknown;
    onOpenPriority: () => void;
  }) => (
    <div data-testid="reading-actions" data-compact={String(compact)}>
      <button onClick={() => commit({ id: "stop" }, "Continue")}>Continue later</button>
      <button onClick={onOpenPriority}>Priority</button>
    </div>
  ),
  ReadingStopUnavailable: ({ onRetry }: { onRetry: () => void }) => (
    <button onClick={onRetry}>Retry reading controls</button>
  ),
}));
vi.mock("../AudiobookViewer", () => ({ AudiobookViewer: () => <div>Local audiobook player</div> }));
vi.mock("../EPUBViewer", () => ({
  EPUBViewer: ({ readingCfiRef, initialCfi, fileUrl, fileData }: {
    readingCfiRef: Ref<() => string>;
    initialCfi?: string;
    fileUrl?: string;
    fileData?: Uint8Array;
  }) => {
    useImperativeHandle(readingCfiRef, () => () => h.cfi, []);
    return <div data-testid="local-ebook" data-resume={initialCfi} data-url={fileUrl ?? ""} data-bytes={fileData?.length} />;
  },
}));
vi.mock("../../../api/documents", () => ({
  getEpubStreamUrl: h.stream,
  readDocumentFile: h.readFile,
}));
vi.mock("../../../api/audiobooks", () => ({
  parseChapters: h.parseChapters,
  parseAudiobookMetadata: vi.fn(async () => ({ duration: 100, chapters: [] })),
}));
vi.mock("../../../api/transcription", () => ({ getTranscript: vi.fn(async () => ({ segments: [] })) }));
vi.mock("../../../lib/languageAudioAlignment", () => ({
  alignmentsFromEbookAlignmentMap: () => [],
  sharedAudioAlignmentRegistry: { add: vi.fn() },
}));
vi.mock("../../../hooks/useAlignmentPlayback", () => ({
  useAlignmentPlayback: () => ({ activeWord: null, lookup: null }),
  useSeekToAlignedWord: () => vi.fn(),
}));
vi.mock("../../audio/AudioSourceControls", () => ({
  useAudioProfileKey: () => "local",
  sameAudioSourceKey: () => false,
}));
vi.mock("../../audio/audioPlayerActions", () => ({ runAudioAction: vi.fn() }));

const renderPair = () => render(<AudiobookEpubSyncView audioDocumentId="audio-doc" epubDocumentId="epub-doc" />);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  h.activate = true;
  h.mobile = false;
  h.session = true;
  h.failed = false;
  h.stream.mockResolvedValue("blob:local-ebook");
  h.readFile.mockResolvedValue(new Uint8Array([1, 2, 3]));
  h.parseChapters.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("accountless audiobook and EPUB split reader", () => {
  it("keeps local file resolution and resumes and saves the EPUB CFI on desktop", async () => {
    renderPair();
    const epub = await screen.findByTestId("local-ebook");
    expect(epub.getAttribute("data-resume")).toBe(h.resume);
    expect(epub.getAttribute("data-url")).toBe("blob:local-ebook");
    expect(h.stream).toHaveBeenCalledWith("/fixtures/book.epub");
    expect(h.readFile).not.toHaveBeenCalled();
    expect(h.parseChapters).toHaveBeenCalledWith("/fixtures/book.m4b");
    expect(h.getReadingSession).toHaveBeenCalledWith("epub-doc");
    expect(screen.getByRole("separator")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continue later" }));
    const [request, action, capture] = h.commit.mock.calls[0];
    expect(request).toEqual({ id: "stop" });
    expect(action).toBe("Continue");
    expect(capture()).toMatchObject({ type: "cfi", cfi: h.cfi });
    fireEvent.click(screen.getByRole("button", { name: "Priority" }));
    expect(h.priority).toHaveBeenCalledWith(["epub-doc"], [h.docs[1]]);
  });

  it("stacks the mobile split, keeps local file fallback and never saves a hidden tab position", async () => {
    h.mobile = true;
    h.activate = false;
    h.stream.mockResolvedValue(null);
    renderPair();
    const epub = await screen.findByTestId("local-ebook");
    expect(h.readFile).toHaveBeenCalledWith("/fixtures/book.epub");
    expect(epub.getAttribute("data-bytes")).toBe("3");
    expect(screen.queryByRole("separator")).toBeNull();
    expect(screen.getByTestId("reading-actions").getAttribute("data-compact")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Continue later" }));
    expect(h.commit.mock.calls[0][2]()).toBeNull();
  });

  it("can retry a failed reading context without disabling the split reader", async () => {
    h.session = false;
    h.failed = true;
    renderPair();
    expect(await screen.findByTestId("local-ebook")).toBeTruthy();
    expect(screen.getByText("Local audiobook player")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Continue later" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry reading controls" }));
    expect(h.refresh).toHaveBeenCalledOnce();
  });
});
