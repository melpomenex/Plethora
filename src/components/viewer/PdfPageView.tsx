import { memo, useCallback, useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
// PDFPageView and EventBus are exported from pdf.js's viewer module. PDFPageView
// owns the per-page DOM (a `.page` div containing canvasWrapper + textLayer +
// annotationLayer), sets the `--scale-factor` / `--user-unit` CSS variables
// itself, and manages the canvas + text-layer render lifecycle. Using it removes
// the hand-rolled DOM/cancel/`parentNode-is-null` defensive code that broke
// text selection on WKWebView and on every pdf.js upgrade.
import { PDFPageView, EventBus, RenderingStates } from "pdfjs-dist/web/pdf_viewer.mjs";
import type { PDFPageProxy, PageViewport } from "pdfjs-dist";
import { HighlightLayer, type StoredHighlight } from "./HighlightLayer";
import { SelectionOverlay } from "./SelectionOverlay";
import type { PdfRect } from "../../types/selection";
import { hasSelectableTextInLayer } from "./pdfTextSelection";
import { buildPdfPageCharLayout, type PdfPageCharLayout } from "../../lib/pdf/pdfCharLayout";
import {
  extractPdfImageRegionBlob,
  extractPdfPageImageRegions,
  hitTestPdfImageRegions,
  MIN_IMAGE_CSS_PX,
  viewportRectToClientRect,
  type PdfImageRegion,
  type PdfViewportRect,
} from "../../lib/pdf/pdfImageRegions";
import { cn } from "../../utils";
import type { PdfEmbeddedLinks } from "./pdfEmbeddedLinks";
import annotationNoteIcon from "pdfjs-dist/web/images/annotation-note.svg?inline";

const annotationIcons = import.meta.glob<string>("/node_modules/pdfjs-dist/web/images/annotation-*.svg", {
  eager: true,
  import: "default",
  query: "?inline",
});

// Cap per-page canvas backing store to 4MP (e.g. 2048×2048). PDF.js defaults to
// 16MP, which causes multi-hundred-MB GPU texture allocations and sluggish
// blits on older integrated GPUs (e.g. Intel HD 630 on Windows 10) at 125-150%
// display scaling or high zoom. 4MP remains crisp on 1080p/1440p displays.
const MAX_CANVAS_PIXELS = 4_194_304;

// PDF.js internally multiplies the page scale by PDF_TO_CSS_UNITS (96/72 ≈
// 1.333) when computing the viewport, so that 1 PDF point ≈ 1.333 CSS pixels
// (the standard 72→96 DPI conversion). This app's `scale` prop is a direct
// user-facing zoom factor where 1.0 = "100%" rendered at PDF-point pixel size
// (612pt page → 612px), matching the previous hand-rolled renderer. To preserve
// that visual sizing, divide the incoming scale by PDF_TO_CSS_UNITS before
// handing it to PDFPageView, which then re-multiplies — netting back to the
// raw scale the app has always used.
const PDF_TO_CSS_UNITS = 96 / 72;

// One process-wide type alias so we don't fight pdf.js's any-typed exports.
type PdfPageViewInstance = InstanceType<typeof PDFPageView>;

// Stable empty array so `selectionPdfRects ?? EMPTY` keeps a constant reference
// (a fresh `[]` per render would defeat SelectionOverlay's useMemo on pdfRects).
const EMPTY_PDF_RECTS: PdfRect[] = [];

export interface PdfPageViewWrapperProps {
  /** The loaded pdf.js document. The wrapper fetches its page on mount. */
  pdf: pdfjsLib.PDFDocumentProxy;
  /** Document ID in the library (attached to image-hover events for registry/occlusion). */
  documentId?: string;
  /** Scroll container ref used to clamp floating image-save overlays to visible bounds. */
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  /** Whether this retained reader is visible in the workspace. */
  isReaderActive?: boolean;
  /** 0-indexed page index (page number is `pageIndex + 1`). */
  pageIndex: number;
  /** Resolved display scale (already incorporates fit-width/fit-page). */
  scale: number;
  /** Optional view-only rotation, added to the page's intrinsic rotation. */
  rotation?: number;
  /** Shared event bus — every page view in a document must share one. */
  eventBus: EventBus;
  embeddedLinks: PdfEmbeddedLinks;
  /** Saved highlights to render over the page. */
  highlights: StoredHighlight[];
  /** PDF-space rects of a persisted selection on this page (null = none). */
  selectionPdfRects?: PdfRect[] | null;
  /** Whether OCR region selection is active (disables text-layer pointer events). */
  ocrActive: boolean;
  /** Called once the text layer has rendered, with the `.textLayer` root div. */
  onTextLayerReady: (pageIndex: number, textLayerDiv: HTMLDivElement | null) => void;
  /** Called with the page viewport whenever it changes (zoom, initial render). */
  onViewportChange: (pageIndex: number, viewport: PageViewport, rotation?: number) => void;
  /** Called with the outer slot element whenever it mounts (null on unmount). */
  onSlotRef: (pageIndex: number, slot: HTMLDivElement | null) => void;
  /** Called with the rendered canvas element whenever it changes. */
  onCanvasRef: (pageIndex: number, canvas: HTMLCanvasElement | null) => void;
  /** Called with whether the page has a selectable text layer. */
  onTextSelectionAvailability: (pageNumber: number, hasSelectableText: boolean) => void;
  /** Called once the page's geometric per-character layout is built (null on unmount). */
  onCharLayoutReady?: (pageIndex: number, layout: PdfPageCharLayout | null) => void;
  /** Optional className for the slot. */
  className?: string;
  /** Optional inline style for the slot (e.g. min size before first render). */
  style?: React.CSSProperties;
  /** Optional children rendered in an OCR overlay layer above the page. */
  children?: React.ReactNode;
}

/**
 * Imperatively hosts a pdf.js `PDFPageView` inside a React-managed slot.
 *
 * React owns the outer slot `<div>` (so virtualization/scroll math still have a
 * stable element to measure). pdf.js owns the inner `.page` div that it creates
 * in its constructor and appends to the slot. The `HighlightLayer` is rendered
 * as a sibling above the `.page` div with `pointer-events: none` so text
 * selection passes through; individual highlight rects re-enable pointer events
 * on hover.
 *
 * The lifecycle: create → `setPdfPage` → `draw()` on mount; `reset()` + `draw()`
 * on scale change; `destroy()` + remove the `.page` div on unmount.
 */
export const PdfPageViewWrapper = memo(function PdfPageViewWrapper({
  pdf,
  documentId,
  scrollContainerRef,
  isReaderActive = true,
  pageIndex,
  scale,
  rotation = 0,
  eventBus,
  embeddedLinks,
  highlights,
  selectionPdfRects,
  ocrActive,
  onTextLayerReady,
  onViewportChange,
  onSlotRef,
  onCanvasRef,
  onTextSelectionAvailability,
  onCharLayoutReady,
  className,
  style,
  children,
}: PdfPageViewWrapperProps) {
  const slotRef = useRef<HTMLDivElement | null>(null);
  const pageViewRef = useRef<PdfPageViewInstance | null>(null);
  const paintAfterHide = useRef(false);
  const [activeViewport, setActiveViewport] = useState<PageViewport | null>(null);
  const pdfPageRef = useRef<PDFPageProxy | null>(null);
  const imageRegionsRef = useRef<PdfImageRegion[]>([]);
  const hoveredRegionIdRef = useRef<string | null>(null);
  const lastDispatchedRectRef = useRef<PdfViewportRect | null>(null);
  // Compensate for PDF.js's internal PDF_TO_CSS_UNITS multiplication so the
  // app's `scale` (1.0 = 100% at PDF-point pixel size) renders the same as the
  // previous hand-rolled renderer. See the PDF_TO_CSS_UNITS comment above.
  const pdfScale = scale / PDF_TO_CSS_UNITS;
  const viewSettings = useRef({ pdfScale, rotation });
  viewSettings.current = { pdfScale, rotation };

  const pageNumber = pageIndex + 1;

  const clearHoveredImage = useCallback(() => {
    if (hoveredRegionIdRef.current !== null) {
      hoveredRegionIdRef.current = null;
      lastDispatchedRectRef.current = null;
      window.dispatchEvent(new CustomEvent("image-leave"));
    }
  }, []);

  useEffect(() => {
    if (ocrActive) {
      clearHoveredImage();
    }
  }, [ocrActive, clearHoveredImage]);

  // Create the PDFPageView once when the slot mounts.
  useEffect(() => {
    const slot = slotRef.current;
    if (!slot) return;
    let cancelled = false;

    const init = async () => {
      const pdfPage = await pdf.getPage(pageNumber);
      if (cancelled) return;
      pdfPageRef.current = pdfPage;

      // Compute the default viewport at the initial scale. Pass pdfScale (already
      // compensated for PDF_TO_CSS_UNITS) so PDFPageView's internal re-multiply
      // nets back to the app's raw scale.
      const settings = viewSettings.current;
      const defaultViewport = pdfPage.getViewport({
        scale: settings.pdfScale,
        rotation: (pdfPage.rotate + settings.rotation) % 360,
      });

      const pageView = new PDFPageView({
        container: slot,
        eventBus,
        id: pageNumber,
        scale: settings.pdfScale,
        defaultViewport,
        textLayerMode: 1, // TextLayerMode.ENABLE = 1
        layerProperties: {
          linkService: embeddedLinks,
          annotationStorage: pdf.annotationStorage,
          enableScripting: false,
        },
        maxCanvasPixels: MAX_CANVAS_PIXELS,
      });
      if (cancelled) {
        try { pageView.destroy(); } catch { /* ignore */ }
        try { pageView.div.remove(); } catch { /* ignore */ }
        return;
      }
      pageViewRef.current = pageView;

      // `setPdfPage` recomputes the viewport (scale * PDF_TO_CSS_UNITS) and resets.
      pageView.rotation = settings.rotation;
      pageView.setPdfPage(pdfPage);
      setActiveViewport(pageView.viewport);
      onViewportChange(pageIndex, pageView.viewport, pageView.rotation);

      // Build the geometric per-character layout in parallel with canvas/text
      // draw so SumatraPDF-style character-by-character selection is ready as
      // soon as the page is visible.
      if (onCharLayoutReady) {
        void pdfPage
          .getTextContent()
          .then((tc) => {
            if (cancelled) return;
            const layout = buildPdfPageCharLayout(pageNumber, tc as any);
            onCharLayoutReady(pageIndex, layout);
            if (layout.chars.length > 0) {
              onTextSelectionAvailability(pageNumber, true);
            }
          })
          .catch(() => {
            // Best-effort; falls back to DOM text-layer selection.
          });
      }

      try {
        await pageView.draw();
      } catch (err: any) {
        if (cancelled) return;
        if (err?.name === "RenderingCancelledException") return;
        console.warn(`[PdfPageView] page ${pageNumber} draw failed:`, err?.message || err);
        return;
      }
      if (cancelled) return;
      // Surface the canvas (lives inside .canvasWrapper after draw).
      onCanvasRef(pageIndex, pageView.canvas ?? null);
      // Surface the text layer root if it rendered.
      const textLayerDiv = pageView.textLayer?.div ?? null;
      onTextLayerReady(pageIndex, textLayerDiv);
      onTextSelectionAvailability(pageNumber, textLayerDiv ? hasSelectableTextInLayer(textLayerDiv) : false);

      // Extract embedded image bounding boxes (best-effort, after first paint)
      // so hovering over PDF images triggers the shared ImageSaveOverlay UX.
      void extractPdfPageImageRegions(pdfPage)
        .then((regions) => {
          if (!cancelled) {
            imageRegionsRef.current = regions;
          }
        })
        .catch(() => {
          // Best-effort; pages without operator lists simply have no hoverable images.
        });
    };

    void init();

    // Also listen for re-renders (e.g. text layer finishing after canvas) so we
    // surface the text layer even if draw() resolves before it's appended.
    const onTextLayerRendered = (evt: any) => {
      if (evt.pageNumber !== pageNumber || cancelled) return;
      const pageView = pageViewRef.current;
      if (!pageView) return;
      const div = pageView.textLayer?.div ?? null;
      onTextLayerReady(pageIndex, div);
      if (div) onTextSelectionAvailability(pageNumber, hasSelectableTextInLayer(div));
    };
    const onPageRendered = (evt: any) => {
      if (evt.pageNumber !== pageNumber || cancelled) return;
      const pageView = pageViewRef.current;
      if (!pageView) return;
      onCanvasRef(pageIndex, pageView.canvas ?? null);
      onViewportChange(pageIndex, pageView.viewport, pageView.rotation);
    };
    const onAnnotationLayerRendered = (event: { pageNumber: number }) => {
      if (event.pageNumber !== pageNumber || cancelled) return;
      const images = slot.querySelectorAll<HTMLImageElement>(
        ".annotationLayer .textAnnotation img, .annotationLayer .fileAttachmentAnnotation img",
      );
      for (const image of images) {
        const name = image.getAttribute("src") ?? "";
        if (!name.startsWith("annotation-")) continue;
        image.src = annotationIcons[`/node_modules/pdfjs-dist/web/images/${name}`] ?? annotationNoteIcon;
      }
    };
    // pdf.js EventBus uses `_on`/`_off` for internal listeners (the public
    // `on` is aliased). `_on` is stable across v5.
    (eventBus as any)._on("textlayerrendered", onTextLayerRendered);
    (eventBus as any)._on("pagerendered", onPageRendered);
    eventBus.on("annotationlayerrendered", onAnnotationLayerRendered);

    return () => {
      cancelled = true;
      (eventBus as any)._off("textlayerrendered", onTextLayerRendered);
      (eventBus as any)._off("pagerendered", onPageRendered);
      eventBus.off("annotationlayerrendered", onAnnotationLayerRendered);
      const pageView = pageViewRef.current;
      if (pageView) {
        try {
          pageView.destroy();
        } catch {
          // ignore — destroy can throw if internal state was already torn down
        }
        // destroy() does not remove the .page div from the slot; do it explicitly.
        try {
          pageView.div.remove();
        } catch {
          /* ignore */
        }
        pageViewRef.current = null;
      }
      onTextLayerReady(pageIndex, null);
      onCanvasRef(pageIndex, null);
      onCharLayoutReady?.(pageIndex, null);
      pdfPageRef.current = null;
      imageRegionsRef.current = [];
      clearHoveredImage();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, pageNumber, embeddedLinks]); // recreate when the document or page number changes

  // A retained tab is display:none while hidden. Some WebViews can discard
  // that canvas surface without telling PDF.js (which still reports FINISHED).
  // Draw once when this slot becomes visible again, not every retained page
  // at once. Preserve the page DOM, PDF worker, viewport and interactive layers.
  useEffect(() => {
    if (!isReaderActive) {
      paintAfterHide.current = true;
      return;
    }
    const slot = slotRef.current;
    const container = scrollContainerRef?.current;
    if (!paintAfterHide.current || !slot || !container) return;

    let observer: IntersectionObserver | null = null;
    let frame = 0;
    const refresh = () => {
      if (!container.clientWidth || !container.clientHeight) return;
      observer?.disconnect();
      paintAfterHide.current = false;
      const pageView = pageViewRef.current;
      // A page loading for the first time will draw when ready. A render
      // already in progress likewise paints a new surface without our help.
      if (!pageView || pageView.renderingState === RenderingStates.RUNNING ||
          pageView.renderingState === RenderingStates.PAUSED) return;
      if (pageView.renderingState === RenderingStates.FINISHED) {
        pageView.reset({
          keepAnnotationLayer: true,
          keepAnnotationEditorLayer: true,
          keepXfaLayer: true,
          keepTextLayer: true,
          keepCanvasWrapper: true,
        });
      }
      // The existing pagerendered/textlayerrendered handlers publish refs and
      // reapply overlays for this replacement exactly like a zoom redraw.
      void pageView.draw().catch((error: unknown) => {
        if (error instanceof Error && error.name === "RenderingCancelledException") return;
        if (pageViewRef.current !== pageView) return;
        console.warn(`[PdfPageView] page ${pageNumber} repaint failed:`, error);
      });
    };
    if (typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) refresh();
      }, { root: container, rootMargin: "64px 0px" });
      observer.observe(slot);
    } else {
      frame = requestAnimationFrame(refresh);
    }
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [isReaderActive, pageNumber, pdf, scrollContainerRef]);

  // Re-render on scale change (zoom / fit-width / fit-page recalculation).
  // PDFPageView.update({ scale }) sets this.scale, recomputes the viewport, and
  // can reset the page, leaving its preserved text layer hidden. The
  // standalone wrapper owns drawing when there is no rendering queue.
  useEffect(() => {
    const pageView = pageViewRef.current;
    if (!pageView) return;
    // pageView.scale holds the compensated value; compare against pdfScale.
    if (Math.abs(pdfScale - pageView.scale) < 1e-6 && rotation === pageView.rotation) return;
    let cancelled = false;
    (async () => {
      try {
        pageView.update({ scale: pdfScale, rotation });
        if (pageView.renderingState === RenderingStates.INITIAL) {
          await pageView.draw();
        }
      } catch (err: any) {
        if (cancelled) return;
        if (err?.name === "RenderingCancelledException") return;
        console.warn(`[PdfPageView] page ${pageNumber} redraw failed:`, err?.message || err);
        return;
      }
      if (cancelled) return;
      setActiveViewport(pageView.viewport);
      onViewportChange(pageIndex, pageView.viewport, pageView.rotation);
      onCanvasRef(pageIndex, pageView.canvas ?? null);
      const div = pageView.textLayer?.div ?? null;
      onTextLayerReady(pageIndex, div);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfScale, rotation]);

  const handlePageMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (ocrActive || e.buttons !== 0) {
        clearHoveredImage();
        return;
      }
      const regions = imageRegionsRef.current;
      const pageView = pageViewRef.current;
      const pdfPage = pdfPageRef.current;
      const viewport = pageView?.viewport;
      if (!regions.length || !pageView || !pdfPage || !viewport) return;

      const pageEl = pageView.div ?? slotRef.current;
      if (!pageEl) return;
      const pageRect = pageEl.getBoundingClientRect();
      if (pageRect.width <= 0 || pageRect.height <= 0) return;

      const vx = ((e.clientX - pageRect.left) / pageRect.width) * viewport.width;
      const vy = ((e.clientY - pageRect.top) / pageRect.height) * viewport.height;

      const hit = hitTestPdfImageRegions(regions, viewport, vx, vy);
      if (!hit) {
        clearHoveredImage();
        return;
      }

      const clipRect = scrollContainerRef?.current?.getBoundingClientRect() ?? null;
      const clientRect = viewportRectToClientRect(hit.viewportRect, pageRect, viewport, clipRect);
      if (!clientRect || clientRect.width < MIN_IMAGE_CSS_PX || clientRect.height < MIN_IMAGE_CSS_PX) {
        clearHoveredImage();
        return;
      }

      const prevRect = lastDispatchedRectRef.current;
      const rectShifted =
        !prevRect ||
        Math.abs(clientRect.left - prevRect.left) > 2 ||
        Math.abs(clientRect.top - prevRect.top) > 2 ||
        Math.abs(clientRect.width - prevRect.width) > 2 ||
        Math.abs(clientRect.height - prevRect.height) > 2;

      if (hoveredRegionIdRef.current === hit.region.id && !rectShifted) {
        return;
      }

      hoveredRegionIdRef.current = hit.region.id;
      lastDispatchedRectRef.current = clientRect;
      const hitRegion = hit.region;

      window.dispatchEvent(
        new CustomEvent("image-hover", {
          detail: {
            src: `pdf-image://${documentId ?? "pdf"}/p${pageNumber}/${hitRegion.id}`,
            documentId,
            pageNumber,
            sourceLabel: `Original PDF · Page ${pageNumber}`,
            rect: clientRect,
            acquireBlob: () =>
              extractPdfImageRegionBlob({
                pdfPage,
                pageNumber,
                region: hitRegion,
                fallbackCanvas: pageViewRef.current?.canvas ?? null,
                fallbackViewport: pageViewRef.current?.viewport ?? null,
              }),
          },
        }),
      );
    },
    [ocrActive, clearHoveredImage, scrollContainerRef, documentId, pageNumber],
  );

  return (
    <div
      ref={(el) => {
        slotRef.current = el;
        onSlotRef(pageIndex, el);
      }}
      data-pdf-page
      data-page-number={pageNumber}
      onMouseMove={handlePageMouseMove}
      onMouseDown={clearHoveredImage}
      onMouseLeave={clearHoveredImage}
      className={cn("relative shadow-lg border border-border bg-white pdfViewer", className)}
      style={{
        contain: "layout style paint",
        ...(pageViewRef.current ? undefined : style),
      }}
    >
      {/* HighlightLayer overlays the PDFPageView's .page div. pointer-events
          none lets text selection pass through to the text layer below; the
          HighlightLayer component re-enables pointer events on individual
          highlight rects when interactive. */}
      <div
        className="pdf-highlight-overlay"
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          zIndex: 3,
        }}
      >
        <HighlightLayer
          pageIndex={pageIndex}
          viewport={activeViewport}
          highlights={highlights}
          interactive={false}
        />
        {/* Persisted-selection overlay: re-derives its rects from the selection's
            PDF-space rects through the current viewport on every render, so it
            tracks the passage across zoom / relayout. Painted only while this
            page is rendered; committed state lives in the viewer. */}
        <SelectionOverlay
          pageIndex={pageIndex}
          viewport={activeViewport}
          pdfRects={selectionPdfRects ?? EMPTY_PDF_RECTS}
        />
      </div>
      {/* OCR overlays (region selector / progress / preview) render above
          everything when OCR is active on this page. Passed in as children by
          the parent, which knows the OCR flow state. */}
      {ocrActive && children ? (
        <div
          className="pdf-ocr-overlay"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "auto",
            zIndex: 4,
          }}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
});
