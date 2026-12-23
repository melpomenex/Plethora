import { useState, useEffect, useRef, useMemo, useLayoutEffect, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";
import { clampMenuPosition } from "../../lib/contextMenus";
import {
  ArrowCounterClockwise,
  ArrowRight,
  ChatCircle,
  CaretDown,
  CheckCircle,
  CircleNotch,
  Clock,
  Eye,
  EyeSlash,
  ImageSquare,
  PencilLine,
  Scissors,
  SkipForward,
  Sparkle,
  Star,
  TextIndent,
  TextOutdent,
  TextT,
  Trash,
  Trophy,
  WarningCircle,
} from "@phosphor-icons/react";
import DOMPurify from "dompurify";
import {
  createExtract,
  updateExtract,
  forgetExtract,
  dismissExtract,
  graduateExtract,
  type Extract,
} from "../../api/extracts";
import { ingestImageFile } from "../../api/image-registry";
import { indentContent, outdentContent } from "../extracts/ExtractContentEditor";
import { useToast } from "../common/Toast";
import { generateProgressiveSummaries } from "../../api/ai";
import { useI18n } from "../../lib/i18n";
import { useSettingsStore } from "../../stores/settingsStore";
import { resolveExtractDisplay } from "../../lib/extractDisclosure";
import { cn } from "../../utils";
import { SESSION_CHROME_BOUNDS } from "../queue/SessionChromeHeader";
import { isEditableEventTarget } from "../queue/EndOfItemTriageBar";
import { useUIStore } from "../../stores/uiStore";
import { useDocumentStore } from "../../stores/documentStore";
import { extractDocumentText, getDocument } from "../../api/documents";
import { loadDocumentQaText } from "../../features/documentQa/sectionContextRequest";
import { GhostContextPeek } from "./GhostContextPeek";
import { renderMarkdown } from "../../utils/markdown";
import { useBreakoutOverlay } from "../viewer/BreakoutOverlayModal";
import { useMobileShell } from "../../hooks/useMobileShell";
import { ResponsiveDialogSheet } from "../adaptive/ResponsiveDialogSheet";
import { Button } from "../md3/Button";
import { bottomDockClearance, useBottomControlsGeometry } from "../mobile/BottomControlsGeometry";
import { useMobilePillBottomOffset, useReadingStopPillPresence } from "../viewer/useReadingStopPillPresence";

interface ExtractScrollItemProps {
    extract: Extract;
    documentTitle: string;
    parentContent?: string | null;
    onRate: (rating: number) => void;
    isRating?: boolean;
    mobileRatingFooterRef?: Ref<HTMLDivElement>;
    mobilePlaybackControls?: ReactNode;
    onCreateCloze: (selectedText: string, range: [number, number]) => void;
    onCreateQA: () => void;
    onCreateFlashcard?: (selectedText: string) => void;
    onUpdate?: (updates: { content: string; html_content?: string; notes?: string }) => void;
}

interface ExtractAttachedImage {
    id: string;
    src: string;
    alt: string;
}

function parseImagesFromHtml(html?: string | null): ExtractAttachedImage[] {
    if (!html) return [];
    const results: ExtractAttachedImage[] = [];
    const imgRe = /<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;
    let match: RegExpExecArray | null;
    while ((match = imgRe.exec(html)) !== null) {
        const tag = match[0];
        const src = match[1];
        const altMatch = tag.match(/\balt=["']([^"']*)["']/i);
        results.push({
            id: `existing-${results.length}-${src.slice(0, 24)}`,
            src,
            alt: altMatch?.[1] || "Extract image",
        });
    }
    return results;
}

function buildExtractHtmlContent(text: string, images: ExtractAttachedImage[]): string {
    const bodyHtml = renderMarkdown(text);
    if (images.length === 0) {
        return DOMPurify.sanitize(bodyHtml);
    }
    const figures = images
        .map(
            (img) =>
                `<figure class="my-3"><img src="${img.src.replace(/"/g, "&quot;")}" alt="${img.alt.replace(/"/g, "&quot;")}" loading="eager" /></figure>`
        )
        .join("");
    return DOMPurify.sanitize(`${bodyHtml}${figures}`, {
        ADD_TAGS: ["figure", "figcaption"],
        ADD_ATTR: ["loading", "alt", "src"],
    });
}

/**
 * Full-screen extract component for scroll mode review.
 * Shows extract content, allows creating flashcards, and provides rating buttons.
 */
export function ExtractScrollItem({
    extract,
    documentTitle,
    parentContent,
    onRate,
    isRating,
    mobileRatingFooterRef,
    mobilePlaybackControls,
    onCreateCloze,
    onCreateQA,
    onCreateFlashcard,
    onUpdate
}: ExtractScrollItemProps) {
    const { t } = useI18n();
    const toast = useToast();
    const isMobile = useMobileShell();
    const [extractStopSheetOpen, setExtractStopSheetOpen] = useState(false);
    useReadingStopPillPresence(isMobile);
    const extractPillBottom = useMobilePillBottomOffset(isMobile);
    const bottomControls = useBottomControlsGeometry();
    const surfaceRef = useRef<HTMLDivElement>(null);
    const [cardToolsOpen, setCardToolsOpen] = useState(false);
    const [clozeSelection, setClozeSelection] = useState<ReturnType<typeof readClozeSelection>>(null);

    // The shell may already inset its content for navigation or audio. Only
    // reserve the part of that clearance that overlaps this review surface.
    useLayoutEffect(() => {
        const surface = surfaceRef.current;
        if (!isMobile || !bottomControls || !surface) return;
        const dockBottom = bottomControls.viewportTop + bottomControls.viewportHeight - bottomDockClearance(bottomControls);
        const updateClearance = () => {
            const overlap = Math.max(0, surface.getBoundingClientRect().bottom - dockBottom);
            surface.style.setProperty("--extract-dock-clearance", `${overlap}px`);
        };
        updateClearance();
        const observer = new ResizeObserver(updateClearance);
        observer.observe(surface);
        return () => {
            observer.disconnect();
            surface.style.removeProperty("--extract-dock-clearance");
        };
    }, [isMobile, bottomControls]);
    const densityMode = useUIStore((s) => s.densityMode);
    const storeParentContent = useDocumentStore(
        (s) => s.documents.find((d) => d.id === extract.document_id)?.content
    );
    const [fetchedParentByDocId, setFetchedParentByDocId] = useState<Record<string, string>>({});
    const [isLoadingParentContent, setIsLoadingParentContent] = useState(false);
    const resolvedParentContent =
        parentContent !== undefined
            ? parentContent
            : (storeParentContent && storeParentContent.trim()
                ? storeParentContent
                : fetchedParentByDocId[extract.document_id]);
    const [isPeekingContext, setIsPeekingContext] = useState(false);
    const [isContextPinned, setIsContextPinned] = useState(false);
    const hasContextSelectionRef = useRef(false);
    const isContextPinnedRef = useRef(false);
    isContextPinnedRef.current = isContextPinned;
    const overscrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Opt-in: progressive summaries are never generated (or shown) unless the
    // user asked for them in Settings → AI → Summarization.
    const summariesEnabled = useSettingsStore(
        (state) => state.settings.ai.aiControls.extractProgressiveSummaries
    );
    const [content, setContent] = useState(extract.content);
    const [notes, setNotes] = useState(extract.notes ?? "");
    const [attachedImages, setAttachedImages] = useState<ExtractAttachedImage[]>(() =>
        parseImagesFromHtml(extract.html_content)
    );
    const [isUploadingImage, setIsUploadingImage] = useState(false);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const [saveStatus, setSaveStatus] = useState<"idle" | "dirty" | "saving" | "saved" | "error">("idle");
    const contentRef = useRef<HTMLTextAreaElement>(null);
    const proseRef = useRef<HTMLDivElement>(null);
    const { breakoutTrigger, breakoutModal } = useBreakoutOverlay(proseRef);
    const lastSavedRef = useRef({
        content: extract.content,
        notes: extract.notes ?? "",
        imagesKey: parseImagesFromHtml(extract.html_content)
            .map((i) => i.src)
            .join("|"),
    });
    const contentValueRef = useRef(content);
    contentValueRef.current = content;
    const notesValueRef = useRef(notes);
    notesValueRef.current = notes;
    const imagesKeyRef = useRef(attachedImages.map((i) => i.src).join("|"));
    imagesKeyRef.current = attachedImages.map((i) => i.src).join("|");
    const onUpdateRef = useRef(onUpdate);
    onUpdateRef.current = onUpdate;
    const prevExtractIdRef = useRef(extract.id);
    const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const statusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isMountedRef = useRef(true);
    const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
    const [summaryGenerationFinished, setSummaryGenerationFinished] = useState(false);
    const [summaryError, setSummaryError] = useState<string | null>(null);
    const [summaries, setSummaries] = useState(extract.progressive_summaries ?? []);
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; selectedText: string } | null>(null);

    const formatDateTime = (dateStr?: string | Date) => {
        if (!dateStr) return "";
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return "";
        return d.toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short"
        });
    };

    const hasBeenModified = useMemo(() => {
        const created = new Date(extract.date_created).getTime();
        const modified = new Date(extract.date_modified).getTime();
        return modified > created + 1000 || saveStatus === "saved";
    }, [extract.date_created, extract.date_modified, saveStatus]);

    // Generate progressive summaries on mount if needed — never unless the
    // user opted in.
    useEffect(() => {
        if (!summariesEnabled) return;
        if (
            extract.max_disclosure_level > 0 &&
            (!extract.progressive_summaries || extract.progressive_summaries.length === 0)
        ) {
            setIsGeneratingSummary(true);
            setSummaryError(null);
            generateProgressiveSummaries(extract.id)
                .then((result) => {
                    if (isMountedRef.current) {
                        setSummaries(result);
                    }
                })
                .catch((err) => {
                    console.error("Failed to generate progressive summaries:", err);
                    if (isMountedRef.current) {
                        setSummaryError(t("extractScrollItem.summaryError"));
                    }
                })
                .finally(() => {
                    if (isMountedRef.current) {
                        setIsGeneratingSummary(false);
                        setSummaryGenerationFinished(true);
                    }
                });
        }
    }, [extract.id, extract.max_disclosure_level, summariesEnabled, t]);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        const nextImages = parseImagesFromHtml(extract.html_content);
        const nextImagesKey = nextImages.map((i) => i.src).join("|");
        const incomingNotes = extract.notes ?? "";

        if (prevExtractIdRef.current !== extract.id) {
            prevExtractIdRef.current = extract.id;
            if (saveTimeoutRef.current) {
                clearTimeout(saveTimeoutRef.current);
                saveTimeoutRef.current = null;
            }
            if (statusTimeoutRef.current) {
                clearTimeout(statusTimeoutRef.current);
                statusTimeoutRef.current = null;
            }
            setContent(extract.content);
            setNotes(incomingNotes);
            setAttachedImages(nextImages);
            lastSavedRef.current = {
                content: extract.content,
                notes: incomingNotes,
                imagesKey: nextImagesKey,
            };
            setSaveStatus("idle");
            return;
        }

        // Sync incoming prop changes only when there are no local unsaved edits,
        // so an in-flight autosave echoing back via onUpdate never clobbers newer typing.
        if (
            contentValueRef.current === lastSavedRef.current.content &&
            extract.content !== contentValueRef.current
        ) {
            setContent(extract.content);
            lastSavedRef.current.content = extract.content;
        }
        if (
            notesValueRef.current === lastSavedRef.current.notes &&
            incomingNotes !== notesValueRef.current
        ) {
            setNotes(incomingNotes);
            lastSavedRef.current.notes = incomingNotes;
        }
        if (
            imagesKeyRef.current === lastSavedRef.current.imagesKey &&
            nextImagesKey !== imagesKeyRef.current
        ) {
            setAttachedImages(nextImages);
            lastSavedRef.current.imagesKey = nextImagesKey;
        }
    }, [extract.id, extract.content, extract.notes, extract.html_content]);

    // Keyboard shortcuts: 1-4 to rate, C for Cloze (Q is handled by EndOfItemTriageBar)
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (isEditableEventTarget(e.target) || isEditableEventTarget(document.activeElement)) {
                return;
            }

            if (e.key === "c" || e.key === "C") {
                e.preventDefault();
                handleCreateCloze();
            } else if (e.key === "1") {
                onRate(1);
            } else if (e.key === "2") {
                onRate(2);
            } else if (e.key === "3") {
                onRate(3);
            } else if (e.key === "4") {
                onRate(4);
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [onRate, onCreateCloze]);

    // Bare Alt hold reveals GhostContextPeek; releasing Alt collapses it unless pinned or selecting
    useEffect(() => {
        const handleAltDown = (e: KeyboardEvent) => {
            if (e.key === "Alt" && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
                if (isEditableEventTarget(e.target) || isEditableEventTarget(document.activeElement)) {
                    return;
                }
                setIsPeekingContext(true);
            } else if (e.key === "Escape") {
                setIsPeekingContext(false);
                setIsContextPinned(false);
            }
        };
        const handleAltUp = (e: KeyboardEvent) => {
            if (e.key === "Alt" && !isContextPinnedRef.current && !hasContextSelectionRef.current) {
                setIsPeekingContext(false);
            }
        };
        const handleBlur = () => {
            if (!isContextPinnedRef.current) {
                setIsPeekingContext(false);
            }
        };
        window.addEventListener("keydown", handleAltDown);
        window.addEventListener("keyup", handleAltUp);
        window.addEventListener("blur", handleBlur);
        return () => {
            window.removeEventListener("keydown", handleAltDown);
            window.removeEventListener("keyup", handleAltUp);
            window.removeEventListener("blur", handleBlur);
            if (overscrollTimerRef.current) {
                clearTimeout(overscrollTimerRef.current);
            }
        };
    }, []);

    const handleExtractFromContext = async (selectedText: string) => {
        if (!extract.document_id || selectedText.trim().length < 3) return;
        try {
            await createExtract({
                document_id: extract.document_id,
                content: selectedText.trim(),
                page_number: extract.page_number,
                note: `Extracted from context peek: ${documentTitle}`,
            });
            toast.success("Extract created");
        } catch (err) {
            console.error("Failed to create extract from context peek:", err);
            toast.error("Failed to create extract");
        }
    };

    // Lazily hydrate parent document content when peeking if the store only holds a summary
    useEffect(() => {
        if (!isPeekingContext) return;
        if (parentContent !== undefined) return;
        if (storeParentContent && storeParentContent.trim()) return;
        if (!extract.document_id) return;
        if (Object.prototype.hasOwnProperty.call(fetchedParentByDocId, extract.document_id)) return;

        let cancelled = false;
        setIsLoadingParentContent(true);
        loadDocumentQaText(extract.document_id, { getDocument, extractDocumentText })
            .then((text) => {
                if (cancelled) return;
                setFetchedParentByDocId((prev) => ({
                    ...prev,
                    [extract.document_id]: text,
                }));
            })
            .catch(() => {
                if (cancelled) return;
                setFetchedParentByDocId((prev) => ({
                    ...prev,
                    [extract.document_id]: "",
                }));
            })
            .finally(() => {
                if (!cancelled) {
                    setIsLoadingParentContent(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [isPeekingContext, parentContent, storeParentContent, extract.document_id, fetchedParentByDocId]);

    useEffect(() => {
        const imagesKey = attachedImages.map((i) => i.src).join("|");
        if (
            content === lastSavedRef.current.content &&
            notes === lastSavedRef.current.notes &&
            imagesKey === lastSavedRef.current.imagesKey
        ) {
            return;
        }

        setSaveStatus("dirty");

        if (saveTimeoutRef.current) {
            clearTimeout(saveTimeoutRef.current);
        }

        const targetExtractId = extract.id;
        const contentToSave = content;
        const notesToSave = notes;
        const imagesToSave = attachedImages;
        const imagesKeyToSave = imagesKey;
        const existingHtmlContent = extract.html_content;

        saveTimeoutRef.current = setTimeout(async () => {
            setSaveStatus("saving");
            try {
                const nextHtml =
                    imagesToSave.length > 0 || Boolean(existingHtmlContent)
                        ? buildExtractHtmlContent(contentToSave, imagesToSave)
                        : undefined;
                await updateExtract({
                    id: targetExtractId,
                    content: contentToSave,
                    ...(nextHtml !== undefined ? { html_content: nextHtml } : {}),
                    note: notesToSave,
                });
                if (!isMountedRef.current || prevExtractIdRef.current !== targetExtractId) return;
                lastSavedRef.current = {
                    content: contentToSave,
                    notes: notesToSave,
                    imagesKey: imagesKeyToSave,
                };
                onUpdateRef.current?.({
                    content: contentToSave,
                    html_content: nextHtml,
                    notes: notesToSave,
                });
                const hasNewerEdits =
                    contentValueRef.current !== contentToSave ||
                    notesValueRef.current !== notesToSave ||
                    imagesKeyRef.current !== imagesKeyToSave;
                if (hasNewerEdits) {
                    setSaveStatus("dirty");
                } else {
                    setSaveStatus("saved");
                    if (statusTimeoutRef.current) {
                        clearTimeout(statusTimeoutRef.current);
                    }
                    statusTimeoutRef.current = setTimeout(() => {
                        if (isMountedRef.current) {
                            setSaveStatus("idle");
                        }
                    }, 2000);
                }
            } catch (error) {
                if (!isMountedRef.current || prevExtractIdRef.current !== targetExtractId) return;
                console.error("Failed to save extract edits:", error);
                setSaveStatus("error");
            }
        }, 800);

        return () => {
            if (saveTimeoutRef.current) {
                clearTimeout(saveTimeoutRef.current);
            }
        };
    }, [content, notes, attachedImages, extract.id, extract.html_content]);

    const handleInsertImageFiles = async (files: FileList | File[]) => {
        const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
        if (imageFiles.length === 0) {
            toast.error("Unsupported file", "Please select a valid image file.");
            return;
        }
        setIsUploadingImage(true);
        try {
            const added: ExtractAttachedImage[] = [];
            for (const file of imageFiles) {
                const asset = await ingestImageFile(file);
                added.push({
                    id: asset.id,
                    src: asset.data_url,
                    alt: asset.file_name || file.name || "Extract image",
                });
            }
            if (added.length > 0) {
                setAttachedImages((prev) => [...prev, ...added]);
                window.dispatchEvent(new CustomEvent("refresh-image-registry"));
                toast.success("Image added to extract");
            }
        } catch (err) {
            toast.error(
                "Failed to insert image",
                err instanceof Error ? err.message : "Could not process image file"
            );
        } finally {
            setIsUploadingImage(false);
        }
    };

    const applyIndentTransform = (direction: "indent" | "outdent") => {
        const el = contentRef.current;
        if (!el) return;
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? 0;
        const res =
            direction === "indent"
                ? indentContent(contentValueRef.current, start, end)
                : outdentContent(contentValueRef.current, start, end);
        contentValueRef.current = res.text;
        setContent(res.text);
        requestAnimationFrame(() => {
            if (contentRef.current) {
                contentRef.current.selectionStart = res.start;
                contentRef.current.selectionEnd = res.end;
            }
        });
    };

    const handleTextareaKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === "Tab") {
            event.preventDefault();
            applyIndentTransform(event.shiftKey ? "outdent" : "indent");
        }
    };

    const handleEditorPaste = (event: React.ClipboardEvent<HTMLElement>) => {
        const items = Array.from(event.clipboardData?.items ?? []);
        const imageFiles = items
            .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
            .map((item) => item.getAsFile())
            .filter((f): f is File => f !== null);
        if (imageFiles.length > 0) {
            event.preventDefault();
            void handleInsertImageFiles(imageFiles);
        }
    };

    const handleEditorDrop = (event: React.DragEvent<HTMLElement>) => {
        const files = event.dataTransfer?.files;
        if (files && files.length > 0) {
            const hasImage = Array.from(files).some((f) => f.type.startsWith("image/"));
            if (hasImage) {
                event.preventDefault();
                void handleInsertImageFiles(files);
            }
        }
    };

    useEffect(() => {
        return () => {
            if (saveTimeoutRef.current) {
                clearTimeout(saveTimeoutRef.current);
            }
            if (statusTimeoutRef.current) {
                clearTimeout(statusTimeoutRef.current);
            }
        };
    }, []);

    const display = resolveExtractDisplay({
        content,
        maxLevel: extract.max_disclosure_level,
        currentLevel: extract.progressive_disclosure_level,
        summaries,
        summariesEnabled,
        isGenerating: isGeneratingSummary,
        hasError: summaryError !== null,
        generationFinished: summaryGenerationFinished,
    });

    const contentLevelLabel =
        display.kind === "summary" && display.stage !== null
            ? t("extractScrollItem.aiSummaryLevel", {
                  current: display.stage,
                  total: extract.max_disclosure_level,
              })
            : display.kind === "partial" && display.fraction !== null
              ? t("extractScrollItem.revealingPercent", {
                    count: Math.round(display.fraction * 100),
                })
              : display.kind === "full" && display.stage !== null
                ? t("extractScrollItem.fullContent")
                : null;

    function readClozeSelection() {
        const textarea = contentRef.current;
        if (!textarea) return null;

        const start = textarea.selectionStart ?? 0;
        const end = textarea.selectionEnd ?? 0;
        const selectedText = textarea.value.slice(start, end).trim();
        if (!selectedText) return null;
        const range: [number, number] = [start, end];
        return { selectedText, range };
    }

    const handleCreateCloze = () => {
        const selection = readClozeSelection();
        if (selection) onCreateCloze(selection.selectedText, selection.range);
    };

    const toggleContextPeek = () => {
        setIsPeekingContext(!isPeekingContext);
        setIsContextPinned(!isPeekingContext);
    };

    const handleContextMenu = (e: React.MouseEvent) => {
        e.preventDefault();
        const textarea = contentRef.current;
        if (!textarea) return;
        const start = textarea.selectionStart ?? 0;
        const end = textarea.selectionEnd ?? 0;
        const selectedText = textarea.value.slice(start, end).trim();
        if (!selectedText) return;
        setContextMenu({ x: e.clientX, y: e.clientY, selectedText });
    };

    const stateLabel = extract.review_count === 0
        ? t("extractScrollItem.newExtract")
        : t("extractScrollItem.review");

    const renderSaveStatus = () => {
        if (saveStatus === "saving") {
            return (
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CircleNotch className="w-3.5 h-3.5 animate-spin" />
                    {t("extractScrollItem.saving")}
                </span>
            );
        }
        if (saveStatus === "saved") {
            return (
                <span className="flex items-center gap-2 text-xs text-emerald-500">
                    <CheckCircle className="w-3.5 h-3.5" />
                    {t("extractScrollItem.saved")}
                </span>
            );
        }
        if (saveStatus === "error") {
            return (
                <span className="flex items-center gap-2 text-xs text-red-500">
                    <WarningCircle className="w-3.5 h-3.5" />
                    {t("extractScrollItem.saveFailed")}
                </span>
            );
        }
        if (saveStatus === "dirty") {
            return (
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <PencilLine className="w-3.5 h-3.5" />
                    {t("extractScrollItem.unsaved")}
                </span>
            );
        }
        return null;
    };

    const ratings = (
        <div className={isMobile ? "grid grid-cols-4 gap-1.5" : "flex items-center justify-center gap-4 mt-2"}>
            {([
                [1, WarningCircle, t("extractScrollItem.again"), "bg-red-500/90 hover:bg-red-500", "bg-error-container text-on-error-container"],
                [2, Star, t("extractScrollItem.hard"), "bg-orange-500/90 hover:bg-orange-500", "bg-secondary-container text-on-secondary-container"],
                [3, CheckCircle, t("extractScrollItem.good"), "bg-blue-500/90 hover:bg-blue-500", "bg-primary-container text-on-primary-container"],
                [4, Sparkle, t("extractScrollItem.easy"), "bg-green-500/90 hover:bg-green-500", "bg-tertiary-container text-on-tertiary-container"],
            ] as const).map(([rating, Icon, label, desktopColor, mobileColor]) => (
                <button
                    key={rating}
                    type="button"
                    onClick={() => onRate(rating)}
                    disabled={isRating}
                    className={cn(
                        "flex items-center justify-center font-medium disabled:opacity-50",
                        isMobile
                            ? cn("md-state md-focus-ring min-h-[48px]! min-w-0 flex-col gap-0.5 rounded-lg px-1 py-1.5 text-xs leading-tight [overflow-wrap:anywhere]", mobileColor)
                            : cn("flex-1 gap-2 rounded-xl py-4 text-white shadow-lg transition-colors", desktopColor)
                    )}
                >
                    <Icon aria-hidden="true" className={isMobile ? "h-4 w-4 shrink-0" : "h-5 w-5"} />
                    <span>{label}</span>
                </button>
            ))}
        </div>
    );

    return (
        <div
            ref={surfaceRef}
            data-extract-scroll-surface="true"
            className={cn(
                "h-full w-full flex flex-col items-center bg-gradient-to-b from-background to-muted/30",
                isMobile
                    ? "min-h-0 overflow-hidden pb-[var(--extract-dock-clearance,0px)]"
                    : cn("justify-center overflow-y-auto", SESSION_CHROME_BOUNDS.SAFE_CONTENT_CLASS)
            )}
        >
            {/* Extract Container */}
            <div
                data-extract-reading-scroll={isMobile || undefined}
                className={cn(
                    "w-full max-w-4xl flex flex-col",
                    isMobile ? "min-h-0 flex-1 gap-3 overflow-y-auto px-3 pt-[68px] pb-3 [&>*]:shrink-0" : "gap-6"
                )}
            >
                {/* Header: badges + document title (in-flow, occupies its own space above the content) */}
                <div className="w-full flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-2">
                        <span className="px-3 py-1.5 bg-yellow-500/20 text-yellow-400 rounded-lg text-sm font-medium flex items-center gap-2">
                            <TextT className="w-4 h-4" />
                            {t("extractScrollItem.extract")}
                        </span>
                        <span className="px-3 py-1.5 bg-blue-500/20 text-blue-400 rounded-lg text-sm font-medium">
                            {stateLabel}
                        </span>
                        {extract.review_count > 0 && (
                            <span className="px-2 py-1 text-xs text-muted-foreground">
                                {t("extractScrollItem.reviewedCount", { count: extract.review_count })}
                            </span>
                        )}
                        {display.stage !== null && (
                            <span className="px-2 py-1.5 text-xs text-muted-foreground flex items-center gap-1.5">
                                <Eye className="w-3 h-3" />
                                {t("extractScrollItem.level", { current: display.stage, total: extract.max_disclosure_level })}
                            </span>
                        )}
                        {densityMode === "architect" && (
                            <div
                                data-architect-telemetry="true"
                                className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-2.5 py-1 font-mono text-[11px] text-muted-foreground"
                            >
                                <span>P{extract.priority_slider ?? 50}</span>
                                <span>S {extract.memory_state?.stability !== undefined ? `${extract.memory_state.stability.toFixed(1)}d` : "—"}</span>
                                <span>D {extract.memory_state?.difficulty !== undefined ? extract.memory_state.difficulty.toFixed(1) : "—"}</span>
                                <span>Reviews {extract.review_count}</span>
                            </div>
                        )}
                    </div>
                    <div className="flex items-center gap-4 max-w-md min-w-0 text-sm text-muted-foreground">
                        <span className="truncate" title={documentTitle}>
                            {t("extractScrollItem.from")} <span className="font-medium text-foreground">{documentTitle}</span>
                            {extract.page_number && <span className="ml-2 opacity-70">{t("extractScrollItem.pageShort", { count: extract.page_number })}</span>}
                        </span>
                        {renderSaveStatus()}
                    </div>
                </div>

                {/* Actions Bar */}
                {isMobile ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <Button
                            variant={isPeekingContext ? "tonal" : "text"}
                            aria-pressed={isPeekingContext}
                            onClick={toggleContextPeek}
                            className="min-h-[48px]! whitespace-normal px-3"
                        >
                            <Eye aria-hidden="true" size={16} />
                            {t("extractScrollItem.peekContext")}
                        </Button>
                        <Button
                            variant="tonal"
                            aria-haspopup="dialog"
                            aria-expanded={cardToolsOpen}
                            onClick={() => {
                                setClozeSelection(readClozeSelection());
                                setCardToolsOpen(true);
                            }}
                            className="min-h-[48px]! whitespace-normal px-3"
                        >
                            {t("extractScrollItem.createCard")}
                            <CaretDown aria-hidden="true" size={16} />
                        </Button>
                    </div>
                ) : (
                <div className="flex items-center justify-end gap-3 flex-wrap">
                    <button
                        type="button"
                        onClick={toggleContextPeek}
                        aria-pressed={isPeekingContext}
                        className="px-3 py-2 bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg font-medium text-xs flex items-center gap-1.5 border border-border/60 transition-colors"
                    >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Peek Context (Alt)</span>
                    </button>
                    {onCreateFlashcard && (
                        <button
                            onClick={() => onCreateFlashcard(extract.content)}
                            className="px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-medium text-sm flex items-center gap-2 transition-colors shadow-sm"
                            title={t("extractScrollItem.createFlashcardHint")}
                        >
                            <Sparkle className="w-4 h-4" />
                            {t("extractScrollItem.createFlashcard")}
                        </button>
                    )}
                    <button
                        onClick={handleCreateCloze}
                        className="px-4 py-2 bg-secondary hover:bg-secondary/80 text-secondary-foreground rounded-lg font-medium text-sm flex items-center gap-2 transition-colors"
                        title={t("extractScrollItem.createClozeHint")}
                    >
                        <Scissors className="w-4 h-4" />
                        {t("extractScrollItem.createCloze")}
                    </button>
                    <button
                        onClick={onCreateQA}
                        className="px-4 py-2 bg-secondary hover:bg-secondary/80 text-secondary-foreground rounded-lg font-medium text-sm flex items-center gap-2 transition-colors"
                        title={t("extractScrollItem.createQaHint")}
                    >
                        <ChatCircle className="w-4 h-4" />
                        {t("extractScrollItem.createQa")}
                    </button>
                </div>
                )}

                <GhostContextPeek
                    isPeeking={isPeekingContext}
                    documentTitle={documentTitle}
                    parentContent={resolvedParentContent}
                    extractText={content}
                    selectionContext={extract.selection_context}
                    isLoading={isLoadingParentContent}
                    isPinned={isContextPinned}
                    onTogglePin={() => setIsContextPinned((prev) => !prev)}
                    onClose={() => {
                        setIsPeekingContext(false);
                        setIsContextPinned(false);
                    }}
                    onExtractSelection={extract.document_id ? handleExtractFromContext : undefined}
                    onHasSelectionChange={(hasSel) => {
                        hasContextSelectionRef.current = hasSel;
                        if (hasSel) {
                            setIsContextPinned(true);
                        }
                    }}
                />

                {/* Content Editor / Progressive Disclosure */}
                <div
                    data-extract-scroll="true"
                    onWheel={(e) => {
                        if (e.currentTarget.scrollTop <= 0 && e.deltaY < -35) {
                            setIsPeekingContext(true);
                            if (overscrollTimerRef.current) {
                                clearTimeout(overscrollTimerRef.current);
                            }
                            overscrollTimerRef.current = setTimeout(() => {
                                setIsPeekingContext(false);
                            }, 2500);
                        } else if (e.deltaY > 10 && isPeekingContext) {
                            setIsPeekingContext(false);
                        }
                    }}
                    className="bg-card border border-border rounded-2xl shadow-xl min-h-[300px] max-h-[60vh] overflow-y-auto relative"
                    onPaste={handleEditorPaste}
                    onDragOver={(e) => {
                        if (Array.from(e.dataTransfer?.items ?? []).some((i) => i.type.startsWith("image/"))) {
                            e.preventDefault();
                        }
                    }}
                    onDrop={handleEditorDrop}
                >
                    <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                            if (e.target.files && e.target.files.length > 0) {
                                void handleInsertImageFiles(e.target.files);
                                e.target.value = "";
                            }
                        }}
                    />
                    {display.kind === "full" && (
                        <>
                            <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1 border-b border-border/40">
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => applyIndentTransform("indent")}
                                        title="Indent (Tab)"
                                        className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                    >
                                        <TextIndent className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyIndentTransform("outdent")}
                                        title="Outdent (Shift+Tab)"
                                        className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                    >
                                        <TextOutdent className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => imageInputRef.current?.click()}
                                        disabled={isUploadingImage}
                                        title="Insert image into extract"
                                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded hover:bg-muted text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                                    >
                                        <ImageSquare className="w-4 h-4" />
                                        <span>{isUploadingImage ? "Adding..." : "Add Image"}</span>
                                    </button>
                                </div>
                                {contentLevelLabel && (
                                    <div className="px-2.5 py-0.5 rounded-lg text-xs font-medium bg-blue-500/20 text-blue-400">
                                        {contentLevelLabel}
                                    </div>
                                )}
                            </div>
                            <textarea
                                ref={contentRef}
                                value={content}
                                onChange={(event) => setContent(event.target.value)}
                                onKeyDown={handleTextareaKeyDown}
                                placeholder={t("extractScrollItem.editContentPlaceholder")}
                                className={cn("w-full min-h-[260px] bg-transparent text-lg leading-relaxed text-foreground outline-none resize-none", isMobile ? "p-5" : "p-8")}
                                onContextMenu={handleContextMenu}
                            />
                            {attachedImages.length > 0 && (
                                <div className="px-8 pb-6 flex flex-wrap gap-3">
                                    {attachedImages.map((img) => (
                                        <div key={img.id} className="relative group inline-block max-w-full">
                                            <img
                                                src={img.src}
                                                alt={img.alt}
                                                className="max-w-full max-h-72 object-contain rounded-lg border border-border"
                                            />
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setAttachedImages((prev) => prev.filter((item) => item.id !== img.id))
                                                }
                                                aria-label={`Remove ${img.alt}`}
                                                className="absolute top-2 right-2 p-1 rounded-full bg-background/90 border border-border text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                                            >
                                                <Trash className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}

                    {display.kind === "loading" && (
                        <div className="flex flex-col items-center justify-center min-h-[300px] text-muted-foreground gap-3">
                            <CircleNotch className="w-6 h-6 animate-spin" />
                            <span className="text-sm">{t("extractScrollItem.generatingSummary")}</span>
                        </div>
                    )}

                    {display.kind === "error" && (
                        <div className="p-10">
                            <div className="text-xs text-amber-400 mb-2">{summaryError}</div>
                            <textarea
                                ref={contentRef}
                                value={content}
                                onChange={(event) => setContent(event.target.value)}
                                placeholder={t("extractScrollItem.editContentPlaceholder")}
                                className="w-full min-h-[300px] bg-transparent text-lg leading-relaxed text-foreground outline-none resize-none"
                                onContextMenu={handleContextMenu}
                            />
                        </div>
                    )}

                    {(display.kind === "summary" || display.kind === "partial") && (
                        <>
                            {contentLevelLabel && (
                                <div className={cn(
                                    "absolute top-3 right-3 z-10 px-3 py-1 rounded-lg text-xs font-medium",
                                    display.kind === "summary"
                                        ? "bg-amber-500/20 text-amber-400"
                                        : "bg-blue-500/20 text-blue-400"
                                )}>
                                    {display.kind === "summary" && <Sparkle className="w-3 h-3 inline mr-1" />}
                                    {contentLevelLabel}
                                </div>
                            )}
                            <div
                                ref={proseRef}
                                className="p-10 text-lg leading-relaxed text-foreground prose prose-lg dark:prose-invert max-w-none"
                                dangerouslySetInnerHTML={{ __html: renderMarkdown(display.text) }}
                            />
                            {breakoutTrigger}
                            {breakoutModal}
                        </>
                    )}

                        {hasBeenModified && (
                            <div 
                                className="absolute bottom-4 right-4 flex items-center gap-1.5 px-2.5 py-1 bg-muted/80 backdrop-blur-sm border border-border rounded-lg text-xs text-muted-foreground cursor-help select-none hover:text-foreground hover:bg-muted transition-all shadow-sm z-20 pointer-events-auto"
                                title={`Last edited: ${formatDateTime(extract.date_modified)}\nCreated: ${formatDateTime(extract.date_created)}`}
                            >
                                <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                                <span>Edited</span>
                            </div>
                        )}
                    </div>

                {/* Notes Editor */}
                <div className={cn(
                    "bg-muted/50 border border-border/50 rounded-xl p-4",
                    "text-sm text-muted-foreground"
                )}>
                    <div className="font-semibold text-xs uppercase tracking-wider mb-2 opacity-70">{t("extractScrollItem.notes")}</div>
                    <textarea
                        value={notes}
                        onChange={(event) => setNotes(event.target.value)}
                        placeholder={t("extractScrollItem.notesPlaceholder")}
                        className="w-full min-h-[90px] bg-transparent text-sm text-foreground outline-none resize-none"
                    />
                </div>

                {/* Lifecycle actions: Forget / Dismiss / Done */}
                <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
                    <button
                        onClick={() => {
                            void forgetExtract(extract.id).then(() => onRate(1));
                        }}
                        className="px-3 py-1.5 text-xs rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex items-center gap-1.5"
                        title="Reset memory state and return to new queue"
                    >
                        <ArrowCounterClockwise className="w-3.5 h-3.5" />
                        Forget
                    </button>
                    <button
                        onClick={() => {
                            void dismissExtract(extract.id, !extract.is_dismissed).then(() => onRate(3));
                        }}
                        className={`px-3 py-1.5 text-xs rounded-lg border transition-colors flex items-center gap-1.5 ${
                            extract.is_dismissed
                                ? "border-primary/40 text-primary bg-primary/10"
                                : "border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                        }`}
                        title={extract.is_dismissed ? "Restore to review queue" : "Remove from review queue (keep in library)"}
                    >
                        <EyeSlash className="w-3.5 h-3.5" />
                        {extract.is_dismissed ? "Undismiss" : "Dismiss"}
                    </button>
                    <button
                        onClick={() => {
                            void graduateExtract(extract.id).then(() => onRate(4));
                        }}
                        className="px-3 py-1.5 text-xs rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex items-center gap-1.5"
                        title="Mark mastered — schedule ~5 years out"
                    >
                        <Trophy className="w-3.5 h-3.5" />
                        Done
                    </button>
                </div>

                {!isMobile && (
                    <>
                        {ratings}
                        <div className="text-center text-xs text-muted-foreground">
                            {t("extractScrollItem.keyboardHints")}
                        </div>
                    </>
                )}
            </div>

            {isMobile && (
                <>
                    <div
                        ref={mobileRatingFooterRef}
                        data-extract-rating-footer
                        className="contents"
                        inert={bottomControls?.blocked || undefined}
                    >
                        {mobilePlaybackControls && (
                            <div className="w-full shrink-0 border-t border-outline-variant bg-surface-container px-3 py-2">
                                <div className="mx-auto flex max-w-4xl flex-col gap-2">
                                    {mobilePlaybackControls}
                                </div>
                            </div>
                        )}
                        <div
                            className="fixed z-[1001] flex flex-col items-end gap-2 pointer-events-none"
                            style={{
                                right: "max(12px, env(safe-area-inset-right, 0px))",
                                bottom: extractPillBottom,
                            }}
                        >
                            <div className="pointer-events-auto inline-flex h-12 items-stretch overflow-hidden rounded-full bg-primary text-primary-foreground shadow-lg">
                                <button
                                    type="button"
                                    disabled={isRating}
                                    className="inline-flex h-full items-center gap-1.5 pl-4 pr-3 text-sm font-semibold active:opacity-85 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                                    onClick={() => onRate(3)}
                                >
                                    <span>{t("readingStop.continue", "Continue later")}</span>
                                    <ArrowRight size={16} weight="bold" aria-hidden="true" />
                                </button>
                                <span className="my-2 w-px bg-primary-foreground/25" aria-hidden="true" />
                                <button
                                    type="button"
                                    disabled={isRating}
                                    aria-label={t("nav.more", "More")}
                                    aria-expanded={extractStopSheetOpen}
                                    className="inline-flex h-full min-w-[44px] items-center justify-center pl-2 pr-3 active:opacity-85 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                                    onClick={() => setExtractStopSheetOpen(true)}
                                >
                                    <CaretDown size={18} weight="bold" aria-hidden="true" />
                                </button>
                            </div>
                        </div>
                    </div>
                    <ResponsiveDialogSheet
                        open={extractStopSheetOpen}
                        onClose={() => setExtractStopSheetOpen(false)}
                        title={t("readingStop.title", "Reading controls")}
                        closeLabel={t("common.close")}
                    >
                        <div className="flex flex-col gap-1 pb-2">
                            <button
                                type="button"
                                disabled={isRating}
                                className="flex w-full min-h-[56px] items-center gap-3 rounded-xl bg-primary/10 px-3 py-2.5 text-left text-foreground transition-colors hover:bg-accent/70 active:bg-accent disabled:opacity-50"
                                onClick={() => {
                                    setExtractStopSheetOpen(false);
                                    onRate(3);
                                }}
                            >
                                <ArrowRight size={20} className="shrink-0 text-primary" aria-hidden="true" />
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-semibold">{t("readingStop.continue", "Continue later")}</div>
                                    <div className="text-xs text-muted-foreground">Return to this extract in normal rotation</div>
                                </div>
                            </button>
                            <button
                                type="button"
                                disabled={isRating}
                                className="flex w-full min-h-[56px] items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-accent/70 active:bg-accent disabled:opacity-50"
                                onClick={() => {
                                    setExtractStopSheetOpen(false);
                                    onRate(2);
                                }}
                            >
                                <SkipForward size={20} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-medium">{t("readingStop.skip", "Skip for now")}</div>
                                    <div className="text-xs text-muted-foreground">Revisit sooner on a shorter interval</div>
                                </div>
                            </button>
                            <button
                                type="button"
                                disabled={isRating}
                                className="flex w-full min-h-[56px] items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-accent/70 active:bg-accent disabled:opacity-50"
                                onClick={() => {
                                    setExtractStopSheetOpen(false);
                                    void dismissExtract(extract.id, !extract.is_dismissed).then(() => onRate(3));
                                }}
                            >
                                <CheckCircle size={20} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-medium">
                                        {extract.is_dismissed
                                            ? t("readingStop.restore", "Restore reading")
                                            : t("readingStop.done", "Done reading")}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                        {extract.is_dismissed ? "Restore to your review queue" : "Remove from queue and keep in library"}
                                    </div>
                                </div>
                            </button>
                            <button
                                type="button"
                                disabled={isRating}
                                className="flex w-full min-h-[56px] items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-accent/70 active:bg-accent disabled:opacity-50"
                                onClick={() => {
                                    setExtractStopSheetOpen(false);
                                    onRate(1);
                                }}
                            >
                                <Clock size={20} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-medium">{t("readingStop.availableNow", "Available now")}</div>
                                    <div className="text-xs text-muted-foreground">Keep ready to revisit right away</div>
                                </div>
                            </button>
                        </div>
                    </ResponsiveDialogSheet>
                    <ResponsiveDialogSheet
                        open={cardToolsOpen}
                        onClose={() => setCardToolsOpen(false)}
                        title={t("extractScrollItem.createCard")}
                        closeLabel={t("common.close")}
                    >
                        <div className="flex flex-col gap-1">
                            {onCreateFlashcard && (
                                <Button variant="text" className="min-h-[48px]! justify-start whitespace-normal text-start" onClick={() => {
                                    setCardToolsOpen(false);
                                    onCreateFlashcard(extract.content);
                                }}>
                                    <Sparkle aria-hidden="true" className="shrink-0" size={20} />
                                    {t("extractScrollItem.createFlashcard")}
                                </Button>
                            )}
                            <Button variant="text" className="min-h-[48px]! justify-start whitespace-normal text-start" disabled={!clozeSelection} onClick={() => {
                                if (!clozeSelection) return;
                                setCardToolsOpen(false);
                                onCreateCloze(clozeSelection.selectedText, clozeSelection.range);
                            }}>
                                <Scissors aria-hidden="true" className="shrink-0" size={20} />
                                {t("extracts.createClozeBtn")}
                            </Button>
                            {!clozeSelection && (
                                <p className="px-6 text-sm text-on-surface-variant">{t("extractScrollItem.selectTextForCloze")}</p>
                            )}
                            <Button variant="text" className="min-h-[48px]! justify-start whitespace-normal text-start" onClick={() => {
                                setCardToolsOpen(false);
                                onCreateQA();
                            }}>
                                <ChatCircle aria-hidden="true" className="shrink-0" size={20} />
                                {t("extracts.createQACard")}
                            </Button>
                        </div>
                    </ResponsiveDialogSheet>
                </>
            )}

            {/* Right-click context menu */}
            {contextMenu && createPortal(
                (() => {
                    const clampedPos = clampMenuPosition(
                        contextMenu.x,
                        contextMenu.y,
                        { w: 200, h: 160 },
                        { w: window.innerWidth, h: window.innerHeight },
                    );
                    return (
                <>
                    <div className="fixed inset-0 z-[9999]" onClick={() => setContextMenu(null)} onContextMenu={(e) => { e.preventDefault(); setContextMenu(null); }} />
                    <div
                        className="fixed z-[10000] bg-card border border-border rounded-lg shadow-xl py-1 min-w-[180px]"
                        style={{ left: clampedPos.x, top: clampedPos.y }}
                    >
                        {onCreateCloze && (
                            <button
                                className="w-full text-left px-3 py-2 text-sm text-foreground hover:bg-muted transition-colors flex items-center gap-2"
                                onClick={() => {
                                    setContextMenu(null);
                                    onCreateCloze(contextMenu.selectedText, [0, 0]);
                                }}
                            >
                                <Scissors className="w-4 h-4 text-muted-foreground" />
                                {t("extractScrollItem.createCloze")}
                            </button>
                        )}
                        {onCreateQA && (
                            <button
                                className="w-full text-left px-3 py-2 text-sm text-foreground hover:bg-muted transition-colors flex items-center gap-2"
                                onClick={() => {
                                    setContextMenu(null);
                                    onCreateQA();
                                }}
                            >
                                <ChatCircle className="w-4 h-4 text-muted-foreground" />
                                {t("extractScrollItem.createQa")}
                            </button>
                        )}
                        {onCreateFlashcard && (
                            <button
                                className="w-full text-left px-3 py-2 text-sm text-foreground hover:bg-muted transition-colors flex items-center gap-2"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setContextMenu(null);
                                    onCreateFlashcard(contextMenu.selectedText);
                                }}
                            >
                                <Sparkle className="w-4 h-4 text-muted-foreground" />
                                {t("extractScrollItem.createFlashcard")}
                            </button>
                        )}
                    </div>
                </>
                    );
                })(),
                document.body,
            )}
        </div>
    );
}
