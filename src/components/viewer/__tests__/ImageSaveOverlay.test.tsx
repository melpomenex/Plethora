import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ImageSaveOverlay } from "../ImageSaveOverlay";

const mockApi = vi.hoisted(() => ({
  ingestImageBlob: vi.fn(),
  ingestRemoteImage: vi.fn(),
  ingestImageFromPath: vi.fn(),
}));
const isTauriMock = vi.hoisted(() => vi.fn(() => false));
const captureAppWindowRegionMock = vi.hoisted(() => vi.fn());
const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("../../../api/image-registry", () => mockApi);
vi.mock("../../common/Toast", () => ({
  useToast: () => mockToast,
}));
vi.mock("../../../lib/i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("../../../lib/tauri", () => ({
  isTauri: isTauriMock,
  // Desktop-style environment so pixel-capture remains a planned strategy.
  isNativeMobile: () => false,
}));
vi.mock("../../../utils/screenshotCapture", () => ({
  captureAppWindowRegion: captureAppWindowRegionMock,
  base64ToBlob: vi.fn(() => new Blob(["captured"], { type: "image/png" })),
}));

vi.mock("../PdfFigureDialog", () => ({
  PdfFigureDialog: ({ sourceLabel, pageNumber, onClose }: {
    sourceLabel?: string;
    pageNumber?: number;
    onClose: () => void;
  }) => (
    <div data-testid="figure-dialog">
      <span>{sourceLabel ?? (pageNumber !== undefined ? `Page ${pageNumber}` : "Figure")}</span>
      <button type="button" onClick={onClose}>Close figure dialog</button>
    </div>
  ),
}));

function hoverImage(
  src = "data:image/png;base64,AA==",
  overrides: Record<string, unknown> = {},
) {
  act(() => {
    window.dispatchEvent(new CustomEvent("image-hover", {
      detail: {
        src,
        documentId: "document-1",
        referrerUrl: "https://www.kew.org/read-and-watch/honey-fungus",
        sourceLabel: "EPUB figure",
        rect: { left: 100, top: 80, width: 320, height: 180 },
        ...overrides,
      },
    }));
  });
}

describe("ImageSaveOverlay", () => {
  beforeEach(() => {
    mockApi.ingestImageBlob.mockReset();
    mockApi.ingestRemoteImage.mockReset();
    mockApi.ingestImageFromPath.mockReset();
    isTauriMock.mockReturnValue(false);
    captureAppWindowRegionMock.mockReset();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("uses native ingestion for remote images so article CORS cannot block occlusion", async () => {
    isTauriMock.mockReturnValue(true);
    mockApi.ingestRemoteImage.mockResolvedValue({ id: "asset-remote" });
    const handleCreateOcclusion = vi.fn();
    window.addEventListener(
      "plethora:create-image-occlusion",
      handleCreateOcclusion as EventListener,
      { once: true },
    );
    render(<ImageSaveOverlay />);
    hoverImage(
      "https://www.kew.org/sites/default/files/Armillaria%20ostoya.jpg.webp?itok=test",
    );

    fireEvent.click(screen.getByTitle("Create image occlusion card"));

    await waitFor(() => {
      expect(mockApi.ingestRemoteImage).toHaveBeenCalledWith(
        "https://www.kew.org/sites/default/files/Armillaria%20ostoya.jpg.webp?itok=test",
        "Armillaria ostoya.jpg.webp",
        "https://www.kew.org/read-and-watch/honey-fungus",
      );
      expect(mockApi.ingestImageBlob).not.toHaveBeenCalled();
      expect(handleCreateOcclusion).toHaveBeenCalledWith(
        expect.objectContaining({
          detail: {
            assetId: "asset-remote",
            documentId: "document-1",
          },
        }),
      );
    });
  });

  it("captures already-rendered pixels when the image host challenges native downloads", async () => {
    isTauriMock.mockReturnValue(true);
    mockApi.ingestRemoteImage.mockRejectedValue(
      new Error("Remote image returned HTTP 403 Forbidden"),
    );
    captureAppWindowRegionMock.mockResolvedValue("AA==");
    mockApi.ingestImageBlob.mockResolvedValue({ id: "asset-captured" });
    const handleCreateOcclusion = vi.fn();
    window.addEventListener(
      "plethora:create-image-occlusion",
      handleCreateOcclusion as EventListener,
      { once: true },
    );
    render(<ImageSaveOverlay />);
    hoverImage("https://www.kew.org/sites/default/files/protected-image.webp");

    fireEvent.click(screen.getByTitle("Create image occlusion card"));

    await waitFor(() => {
      expect(captureAppWindowRegionMock).toHaveBeenCalledWith({
        left: 100,
        top: 80,
        width: 320,
        height: 180,
      });
      expect(mockApi.ingestImageBlob).toHaveBeenCalledWith(
        expect.any(Blob),
        expect.stringMatching(/^captured-image-\d+\.png$/),
      );
      expect(handleCreateOcclusion).toHaveBeenCalledWith(
        expect.objectContaining({
          detail: {
            assetId: "asset-captured",
            documentId: "document-1",
          },
        }),
      );
    });
  });

  it("shows registry, image-occlusion, and explain-figure actions for a hovered image", () => {
    render(<ImageSaveOverlay />);

    hoverImage();

    expect(screen.getByTitle("Save to Image Registry")).toBeInTheDocument();
    expect(screen.getByTitle("Create image occlusion card")).toBeInTheDocument();
    expect(screen.getByTitle("Explain figure")).toBeInTheDocument();
  });

  it("clamps overlay buttons inside the viewport when the image top is scrolled above the edge", () => {
    render(<ImageSaveOverlay />);

    hoverImage("data:image/png;base64,AA==", {
      rect: { left: 100, top: -60, width: 320, height: 400 },
    });

    const overlay = document.querySelector('[data-image-save-overlay="true"]') as HTMLElement;
    expect(overlay).toBeTruthy();
    expect(Number.parseFloat(overlay.style.top)).toBeGreaterThanOrEqual(12);
  });

  it("hides overlay when the hovered image is completely off-screen", () => {
    render(<ImageSaveOverlay />);

    hoverImage("data:image/png;base64,AA==", {
      rect: { left: 100, top: -400, width: 320, height: 180 },
    });

    expect(screen.queryByTitle("Save to Image Registry")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Explain figure")).not.toBeInTheDocument();
  });

  it("opens Explain figure dialog from an image without saving to the registry", async () => {
    const pdfBlob = new Blob(["pdf-png"], { type: "image/png" });
    const acquireBlob = vi.fn().mockResolvedValue({
      blob: pdfBlob,
      fileName: "epub-diagram.png",
    });
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:mock-figure");
    URL.revokeObjectURL = vi.fn();
    const origImage = globalThis.Image;
    class MockImage {
      naturalWidth = 400;
      naturalHeight = 300;
      width = 400;
      height = 300;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    globalThis.Image = MockImage as unknown as typeof Image;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      fillStyle: "#ffffff",
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => "data:image/png;base64,MOCK");

    try {
      render(<ImageSaveOverlay />);
      hoverImage("pdf-image://doc-epub/fig-1", {
        sourceLabel: "EPUB figure",
        acquireBlob,
      });

      fireEvent.click(screen.getByTitle("Explain figure"));

      await waitFor(() => {
        expect(acquireBlob).toHaveBeenCalledTimes(1);
        expect(mockApi.ingestImageBlob).not.toHaveBeenCalled();
        expect(screen.getByTestId("figure-dialog")).toHaveTextContent("EPUB figure");
      });
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
      globalThis.Image = origImage;
      HTMLCanvasElement.prototype.getContext = origGetContext;
      HTMLCanvasElement.prototype.toDataURL = origToDataURL;
    }
  });

  it("saves the image and launches the occlusion editor with its registry asset", async () => {
    mockApi.ingestImageBlob.mockResolvedValue({ id: "asset-1" });
    const handleCreateOcclusion = vi.fn();
    window.addEventListener(
      "plethora:create-image-occlusion",
      handleCreateOcclusion as EventListener,
      { once: true },
    );
    render(<ImageSaveOverlay />);
    hoverImage();

    fireEvent.click(screen.getByTitle("Create image occlusion card"));

    await waitFor(() => {
      expect(mockApi.ingestImageBlob).toHaveBeenCalledTimes(1);
      expect(handleCreateOcclusion).toHaveBeenCalledWith(
        expect.objectContaining({
          detail: {
            assetId: "asset-1",
            documentId: "document-1",
          },
        }),
      );
    });
  });

  it("uses custom acquireBlob provider for PDF embedded images on save and occlusion", async () => {
    const pdfBlob = new Blob(["pdf-png"], { type: "image/png" });
    const acquireBlob = vi.fn().mockResolvedValue({
      blob: pdfBlob,
      fileName: "pdf-page-2-image-123.png",
    });
    mockApi.ingestImageBlob.mockResolvedValue({ id: "asset-pdf-1" });

    render(<ImageSaveOverlay />);
    act(() => {
      window.dispatchEvent(
        new CustomEvent("image-hover", {
          detail: {
            src: "pdf-image://doc-pdf/p2/img-0",
            documentId: "doc-pdf",
            rect: { left: 120, top: 90, width: 280, height: 200 },
            acquireBlob,
          },
        }),
      );
    });

    fireEvent.click(screen.getByTitle("Save to Image Registry"));

    await waitFor(() => {
      expect(acquireBlob).toHaveBeenCalledTimes(1);
      expect(mockApi.ingestImageBlob).toHaveBeenCalledWith(
        pdfBlob,
        "pdf-page-2-image-123.png",
      );
      expect(mockToast.success).toHaveBeenCalledTimes(1);
    });
  });

  it("refuses Explain Figure when documentId is missing so privacy checks cannot be bypassed", async () => {
    render(<ImageSaveOverlay />);
    act(() => {
      window.dispatchEvent(
        new CustomEvent("image-hover", {
          detail: {
            src: "https://example.com/figure.png",
            sourceLabel: "Article figure",
            rect: { left: 120, top: 90, width: 280, height: 200 },
          },
        }),
      );
    });

    fireEvent.click(screen.getByTitle("Explain figure"));

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith(
        "Explain Figure Unavailable",
        expect.stringMatching(/privacy settings cannot be verified/i),
      );
    });
    expect(screen.queryByTestId("pdf-figure-dialog")).not.toBeInTheDocument();
  });
});
