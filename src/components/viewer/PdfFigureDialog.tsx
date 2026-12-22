import { useEffect, useId, useRef, useState } from "react";
import type { Document } from "../../types/document";
import { getDocumentAuto } from "../../api/documents";
import { normalizeDocumentPrivacy } from "../../lib/documentPrivacy";
import { buildVisualArtifactFromPayload } from "../../lib/visuals/agent/orchestrator";
import { saveVisualArtifact } from "../../lib/visuals/persistence/repository";
import { useLLMProvidersStore } from "../../stores/llmProvidersStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { getActiveConversationCloudConfig } from "../../lib/ai/providers/cloudProvider";
import { ensureCloudAiDisclosure, type CloudAiDisclosureInfo } from "../../lib/privacy/cloudAiDisclosure";
import { messageForCloudAiDisclosure } from "../../lib/privacy/cloudAiDisclosureUi";
import {
  explainPdfFigure, FigureReplyError, figureChatGptDisclosure, figureDestination, figureModelBlock, figureOutputTokens,
  isFigurePlanLimit, isFigureVisionModel,
  LOCAL_FIGURE_DEADLINE_MS, REMOTE_FIGURE_DEADLINE_MS, usesNativeLocalFigureStream,
  type FigureExplanation, type PdfFigureCrop,
} from "../../lib/pdf/figureTutoring";

export function PdfFigureDialog({ crop, doc, pageNumber, title, sourceLabel, onClose }: {
  crop: PdfFigureCrop;
  doc: Pick<Document, "id" | "isAiExcluded" | "isLocalOnly" | "metadata">;
  pageNumber?: number;
  title?: string;
  sourceLabel?: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const backdrop = useRef(false);
  const runner = useRef<AbortController | null>(null);
  const currentDoc = useRef(doc);
  currentDoc.current = doc;
  const heading = useId();
  const disclosure = useId();
  const arrow = useId();
  const providers = useLLMProvidersStore((s) => s.providers);
  const strictLocalOnly = useSettingsStore((s) => s.settings.ai.strictLocalOnly === true);
  const defaultProvider = useLLMProvidersStore(getActiveConversationCloudConfig);
  const options = providers.filter(isFigureVisionModel);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const privacy = {
    isAiExcluded: doc.isAiExcluded || doc.metadata?.isAiExcluded,
    isLocalOnly: doc.isLocalOnly || doc.metadata?.isLocalOnly,
  };
  const allowedOptions = options.filter((provider) => !figureModelBlock(privacy, strictLocalOnly, provider));
  const selected = selectedId
    ? options.find((provider) => provider.id === selectedId)
    : allowedOptions.find((provider) => provider.id === defaultProvider?.id) ??
      allowedOptions[0] ?? options.find((provider) => provider.id === defaultProvider?.id) ?? options[0];
  const destination = selected ? figureDestination(selected) : null;
  const localStream = selected ? usesNativeLocalFigureStream(selected) : false;
  const block = figureModelBlock(privacy, strictLocalOnly, selected);
  const [pending, setPending] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [receiving, setReceiving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [planLimit, setPlanLimit] = useState(false);
  const [permission, setPermission] = useState<{ info: CloudAiDisclosureInfo; settle: (allowed: boolean) => void } | null>(null);
  const [result, setResult] = useState<FigureExplanation | null>(null);
  const [showCallouts, setShowCallouts] = useState(true);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || !el.open) return;
      const focused = document.activeElement?.closest("dialog[open]");
      if (focused && focused !== el) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) el.close();
    };
    window.addEventListener("keydown", handleEscape, true);
    return () => {
      runner.current?.abort();
      runner.current = null;
      window.removeEventListener("keydown", handleEscape, true);
    };
  }, []);

  useEffect(() => {
    if (!pending || !localStream) return;
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [pending, localStream]);

  function cancelLocal() {
    if (!runner.current || !localStream) return;
    setCancelling(true);
    runner.current.abort();
  }

  async function explain() {
    if (runner.current || !selected || !destination || block) return;
    const controller = new AbortController();
    runner.current = controller;
    setPending(true);
    setElapsed(0);
    setReceiving(false);
    setCancelling(false);
    setResult(null);
    setError(null);
    setPlanLimit(false);
    let timeout: number | undefined;
    try {
      if (selected.provider === "chatgpt-plan") {
        const allowed = await ensureCloudAiDisclosure({
          ...figureChatGptDisclosure, model: selected.model, signal: controller.signal,
        }, (info, signal) => new Promise<boolean>((resolve) => {
          if (signal?.aborted) { resolve(false); return; }
          const cancelled = () => settle(false);
          const settle = (value: boolean) => {
            signal?.removeEventListener("abort", cancelled);
            if (!controller.signal.aborted) setPermission(null);
            resolve(value);
          };
          signal?.addEventListener("abort", cancelled, { once: true });
          setPermission({ info, settle });
        }));
        if (controller.signal.aborted) return;
        if (!allowed) { setError("Nothing was sent to ChatGPT."); return; }
      }
      // Never authorize a stale document or a different model/endpoint than was
      // disclosed. Default to no request if the document can't be reloaded.
      let sourcePolicy = {
        isAiExcluded: currentDoc.current.isAiExcluded || currentDoc.current.metadata?.isAiExcluded,
        isLocalOnly: currentDoc.current.isLocalOnly || currentDoc.current.metadata?.isLocalOnly,
      };
      if (!doc.id) {
        setError("The source document is unavailable, so privacy settings cannot be verified.");
        return;
      }
      const fresh = await getDocumentAuto(doc.id);
      if (controller.signal.aborted) return;
      if (!fresh || currentDoc.current.id !== doc.id) {
        setError("The source document is no longer available.");
        return;
      }
      const flags = normalizeDocumentPrivacy(fresh);
      sourcePolicy = {
        isAiExcluded: flags.isAiExcluded || sourcePolicy.isAiExcluded,
        isLocalOnly: flags.isLocalOnly || sourcePolicy.isLocalOnly,
      };
      const latest = useLLMProvidersStore.getState().getProvider(selected.id);
      if (!latest || latest !== selected) {
        setError("The model settings changed. Review the new settings before trying again.");
        return;
      }
      const localOnly = useSettingsStore.getState().settings.ai.strictLocalOnly === true;
      const blocked = figureModelBlock(sourcePolicy, localOnly, latest);
      if (blocked) {
        setError(blocked);
        return;
      }
      timeout = window.setTimeout(() => {
        if (runner.current !== controller || controller.signal.aborted) return;
        setError(localStream
          ? "Ollama did not finish within five minutes. It may be busy with another request. Try again when it is idle."
          : "The model did not respond in time. Check the connection or try another vision model.");
        if (localStream) {
          setCancelling(true);
        } else {
          runner.current = null;
          setPending(false);
        }
        controller.abort();
      }, localStream ? LOCAL_FIGURE_DEADLINE_MS : REMOTE_FIGURE_DEADLINE_MS);
      const explanation = await explainPdfFigure({
        config: latest, document: sourcePolicy, strictLocalOnly: localOnly, crop,
        remoteTransferApproved: !destination.local, signal: controller.signal,
        onExplanationChunk: () => { if (!controller.signal.aborted) setReceiving(true); },
      });
      if (!controller.signal.aborted) {
        setShowCallouts(true);
        setResult(explanation);
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (selected.provider === "chatgpt-plan" && isFigurePlanLimit(failure)) {
          setError("ChatGPT has reached a usage limit. Your crop is still here. Check when access resets, or choose another vision model.");
          setPlanLimit(true);
          return;
        }
        const code = failure && typeof failure === "object" && "code" in failure ? failure.code : undefined;
        if (selected.provider === "chatgpt-plan" &&
            (code === "reconnect_required" || code === "sign_in_required" || code === "keychain_required")) {
          setError("ChatGPT isn’t available through this connection. Reconnect ChatGPT in Settings → AI subscriptions, or unlock your device keychain if prompted.");
          return;
        }
        const message = failure instanceof FigureReplyError
          ? failure.message : localStream
            ? "Ollama couldn’t complete the request. Check that it’s running and the vision model is installed."
            : "The figure couldn’t be explained. Check the configured model supports images and try again.";
        setError(message);
      }
    } finally {
      if (timeout !== undefined) window.clearTimeout(timeout);
      if (runner.current === controller) {
        runner.current = null;
        setPending(false);
        setCancelling(false);
      }
    }
  }

  function isBackdrop(event: React.MouseEvent<HTMLDialogElement> | React.PointerEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return false;
    const b = event.currentTarget.getBoundingClientRect();
    return event.clientX < b.left || event.clientX >= b.right || event.clientY < b.top || event.clientY >= b.bottom;
  }
  const svgWidth = 700;
  const svgHeight = svgWidth * crop.height / crop.width;
  const callouts = result?.callouts ?? [];

  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      className="m-auto max-h-[90dvh] w-[min(92vw,68rem)] max-w-none overflow-auto rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl backdrop:bg-black/65"
      onClose={() => { runner.current?.abort(); onClose(); }}
      onKeyDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => { backdrop.current = event.isPrimary && event.button === 0 && isBackdrop(event); }}
      onPointerCancel={() => { backdrop.current = false; }}
      onClick={(event) => {
        const close = backdrop.current && isBackdrop(event);
        backdrop.current = false;
        if (close) event.currentTarget.close();
      }}
    >
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id={heading} className="text-lg font-semibold">
            {title ?? (pageNumber !== undefined ? "Explain PDF figure" : "Explain figure")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {sourceLabel ?? (pageNumber !== undefined ? `Original PDF · Page ${pageNumber} · Selected region` : "Selected figure")}
          </p>
        </div>
        <button autoFocus type="button" className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted" onClick={() => dialog.current?.close()}>Close</button>
      </header>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div>
          <figure className="relative isolate inline-block w-full overflow-hidden rounded-lg border border-border bg-white align-top">
            <img
              src={crop.imageUrl}
              width={crop.width}
              height={crop.height}
              alt={pageNumber !== undefined ? 'Selected region of the original PDF, page ' + pageNumber : (sourceLabel ?? "Selected figure")}
              className="block h-auto w-full"
            />
            {showCallouts && callouts.length > 0 && (
              <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox={'0 0 ' + svgWidth + ' ' + svgHeight}>
                <defs>
                  <marker id={arrow} markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" refX="11" refY="6" orient="auto">
                    <path d="M 0 1 L 11 6 L 0 11 z" fill="#b45309" stroke="#fff" strokeWidth="1" />
                  </marker>
                </defs>
                {callouts.map(({ x, y }, index) => {
                  const tx = x * svgWidth;
                  const ty = y * svgHeight;
                  const bx = Math.min(svgWidth - 15, Math.max(15, tx + (x > 0.5 ? -41 : 41)));
                  const by = Math.min(svgHeight - 15, Math.max(15, ty + (y > 0.5 ? -26 : 26)));
                  return (
                    <g key={index}>
                      <line x1={bx} y1={by} x2={tx} y2={ty} stroke="#fff" strokeWidth="5" strokeLinecap="round" />
                      <line x1={bx} y1={by} x2={tx} y2={ty} stroke="#b45309" strokeWidth="2.8" strokeLinecap="round" markerEnd={'url(#' + arrow + ')'} />
                      <circle cx={bx} cy={by} r="13" fill="#78350f" stroke="#fff" strokeWidth="2" />
                      <text x={bx} y={by + 5} fill="#fff" fontSize="15" fontWeight="700" textAnchor="middle">{index + 1}</text>
                    </g>
                  );
                })}
              </svg>
            )}
          </figure>
          {callouts.length > 0 && (
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={showCallouts} onChange={(event) => setShowCallouts(event.target.checked)} />
              Show numbered arrows
            </label>
          )}
        </div>
        <div className="min-w-0 space-y-3 break-words text-sm">
          {options.length > 0 && (
            <label className="block space-y-1">
              <span className="font-medium">Vision model</span>
              <select
                className="block w-full rounded-md border border-border bg-background px-2 py-2"
                value={selected?.id ?? ""}
                disabled={pending}
                onChange={(event) => { setSelectedId(event.target.value); setResult(null); setError(null); setPlanLimit(false); }}
              >
                {!selected && <option value="" disabled>Choose a model</option>}
                {options.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}: {provider.model}</option>)}
              </select>
            </label>
          )}
          {block ? <p className="text-muted-foreground" role="status">{block}</p> : destination && selected && (
            <>
              <p id={disclosure} className="text-muted-foreground">
                {destination.local
                  ? "The selected image stays on this device."
                  : selected.provider === "chatgpt-plan"
                    ? <>Only the image shown here is sent to ChatGPT, not the full PDF or surrounding text. This uses your ChatGPT plan allowance or available credits.</>
                    : <>Only the image shown here goes to <span className="font-medium text-foreground">{destination.label}</span>. One model request, up to {figureOutputTokens(selected).toLocaleString()} output tokens. Your provider may charge for image input and the response.</>}
              </p>
              {!result && (
                <button type="button" className="rounded-md bg-primary px-3 py-2 font-medium text-primary-foreground disabled:opacity-60" disabled={pending}
                  aria-describedby={disclosure} onClick={() => void explain()}>
                  {pending ? "Explaining figure…" : destination.local ? "Explain figure" : "Send crop and explain"}
                </button>
              )}
            </>
          )}
          {pending && localStream ? (
            <div className="space-y-2">
              <div className="text-muted-foreground">
                <span role="status">{cancelling ? "Cancelling request…" : receiving ? "Receiving the explanation…" : "Waiting for Ollama. The model may be loading or queued."}</span>
                <span className="ml-2 tabular-nums" aria-hidden="true">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</span>
              </div>
              <button type="button" className="rounded-md border border-border px-3 py-1.5 disabled:opacity-60" disabled={cancelling} onClick={cancelLocal}>Cancel request</button>
            </div>
          ) : pending && <p className="sr-only" role="status">Waiting for the selected vision model.</p>}
          {permission && (
            <section className="space-y-2 rounded-md border border-border p-3" aria-label="ChatGPT cloud permission">
              <h3 className="font-semibold">Send content to ChatGPT?</h3>
              <p className="whitespace-pre-line text-muted-foreground">{messageForCloudAiDisclosure(permission.info)}</p>
              <div className="flex flex-wrap gap-2">
                <button autoFocus type="button" className="rounded bg-primary px-3 py-2 text-primary-foreground" onClick={() => permission.settle(true)}>Allow and remember</button>
                <button type="button" className="rounded border px-3 py-2" onClick={() => permission.settle(false)}>Cancel</button>
              </div>
            </section>
          )}
          {error && (
            <div role="alert" className="space-y-2 rounded-md border border-border p-3">
              <p>{error}</p>
              {planLimit && <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer" className="font-medium underline">Manage ChatGPT usage</a>}
            </div>
          )}
          {result && (
            <section aria-label="Figure explanation" aria-live="polite" className="space-y-2">
              <h3 className="font-semibold">AI interpretation</h3>
              <p>{result.summary}</p>
              {callouts.length ? (
                <ol className="list-decimal space-y-2 pl-5 marker:font-bold">
                  {callouts.map((entry, index) => (
                    <li key={index}>
                      <strong>{entry.label}</strong>: {entry.explanation}
                      <span className="block text-xs text-muted-foreground">Visual cue: {entry.evidence}</span>
                    </li>
                  ))}
                </ol>
              ) : <p className="text-muted-foreground">No confident targets to mark on this crop.</p>}
              {crop && (
                <button
                  type="button"
                  className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                  onClick={() => {
                    const artifact = buildVisualArtifactFromPayload(
                      {
                        kind: "annotated-figure",
                        annotatedFigure: {
                          imageDataUrl: crop.imageUrl,
                          width: crop.width,
                          height: crop.height,
                          summary: result.summary,
                          callouts: callouts.map((c, idx) => ({
                            id: `callout_${idx + 1}`,
                            x: c.x,
                            y: c.y,
                            label: c.label,
                            evidence: c.evidence,
                            explanation: c.explanation,
                          })),
                        },
                      },
                      {
                        title: pageNumber !== undefined ? `PDF Figure (p.${pageNumber})` : (sourceLabel ?? "Figure"),
                        description: result.summary,
                        provenance: {
                          kind: "source-annotated",
                          sourceRefs: pageNumber !== undefined ? [{ page: pageNumber }] : [],
                        },
                      }
                    );
                    void saveVisualArtifact(artifact);
                  }}
                >
                  Save as visual artifact
                </button>
              )}
            </section>
          )}
        </div>
      </div>
    </dialog>
  );
}
