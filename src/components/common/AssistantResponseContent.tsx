import { Brain, CaretDown, Check, CircleNotch } from "@phosphor-icons/react";
import DOMPurify from "dompurify";
import { Fragment, memo, useMemo, useRef } from "react";
import { useI18n } from "../../lib/i18n";
import { renderMarkdown } from "../../utils/markdown";
import { parseAssistantThinking } from "../../utils/assistantThinking";

import { splitInlineVisualsV2, type InlineVisualPartV2 } from "../../lib/visuals/agent/protocol";
import { InlineSpatialDisclosure } from "../visuals/InlineSpatialDisclosure";
import { UniversalDiagramCard } from "../visuals/UniversalDiagramCard";
import "../study-plans/lessons/visualLesson.css";

function InlineDiagram({
  part,
  conversationId,
  messageId,
  streaming,
  partIndex,
}: {
  part: Exclude<InlineVisualPartV2, { type: "text" }>;
  conversationId?: string;
  messageId?: string;
  streaming: boolean;
  partIndex: number;
}) {
  if (part.type === "spatial-demo") {
    return "demoId" in part
      ? <InlineSpatialDisclosure key={`${part.demoId}-${partIndex}`} demoId={part.demoId} />
      : <InlineSpatialDisclosure key={`${messageId ?? "inline"}-${partIndex}`} rawScene={part.rawScene} />;
  }
  if (part.type === "visual") {
    return (
      <UniversalDiagramCard
        legacyVisual={part.visual}
        partial={part.partial}
        streaming={streaming}
        conversationId={conversationId}
        messageId={messageId}
      />
    );
  }
  return (
    <UniversalDiagramCard
      legacyVisual={part.payload?.kind === "specialized" ? part.payload.specialized : undefined}
      payload={part.payload}
      title={part.title}
      description={part.description}
      partial={part.partial}
      streaming={streaming}
      conversationId={conversationId}
      messageId={messageId}
    />
  );
}

export type AssistantThinkingStatus = "running" | "complete" | "interrupted";

interface AssistantResponseContentProps {
  content: string;
  onTimestampClick?: (seconds: number) => void;
  /** Optional separately persisted thinking text. */
  thinking?: string;
  /** `running` buffers delimiter prefixes split across streamed chunks. */
  status?: AssistantThinkingStatus;
  /** Keep plain-text chat surfaces plain while still showing the disclosure. */
  markdown?: boolean;
  className?: string;
  conversationId?: string;
  messageId?: string;
  /** Do not expose spatial answers in a hint before the solution is revealed. */
  allowSpatial?: boolean;
}

function ResponseBody({
  isAnswer,
  onTimestampClick,
  content,
  markdown,
  className,
}: {
  isAnswer?: boolean;
  content: string;
  onTimestampClick?: (seconds: number) => void;
  markdown: boolean;
  className: string;
}) {
  const hasTimestamps = Boolean(onTimestampClick);
  // React replaces the text nodes when the inner HTML prop changes identity.
  // Keep the prop stable while opening menus or updating the seek callback.
  const innerHtml = useMemo(() => {
    if (!markdown && !hasTimestamps) return undefined;
    const root = document.createElement("div");
    if (markdown) root.innerHTML = DOMPurify.sanitize(renderMarkdown(content, { mathOutput: "mathml" }));
    else root.textContent = content;
    if (hasTimestamps) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      while (walker.nextNode()) nodes.push(walker.currentNode as Text);
      for (const node of nodes) {
        if (node.parentElement?.closest("a,code,pre,button")) continue;
        const text = node.textContent ?? "";
        const pattern = /\[(?:(\d+):)?(\d+):([0-5]\d)\]/g;
        const fragment = document.createDocumentFragment(); let last = 0;
        for (const match of text.matchAll(pattern)) {
          fragment.append(text.slice(last, match.index));
          const button = document.createElement("button"); button.type = "button";
          button.className = "assistant-timestamp-link text-primary underline focus-visible:ring-2 focus-visible:ring-primary";
          button.dataset.seconds = String(Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3]));
          button.textContent = match[0]; button.setAttribute("aria-label", `Seek to ${match[0]}`);
          fragment.append(button); last = match.index! + match[0].length;
        }
        if (last) { fragment.append(text.slice(last)); node.replaceWith(fragment); }
      }
    }
    return { __html: root.innerHTML };
  }, [content, markdown, hasTimestamps]);

  if (!content) return null;
  return innerHtml ? (
    <div data-assistant-answer={isAnswer} className={`${className} ${markdown ? "" : "whitespace-pre-wrap"}`} onClick={(event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-seconds]");
      if (button) onTimestampClick?.(Number(button.dataset.seconds));
    }} dangerouslySetInnerHTML={innerHtml} />
  ) : (
    <div data-assistant-answer={isAnswer} className={`${className} whitespace-pre-wrap`}>{content}</div>
  );
}

export const AssistantResponseContent = memo(function AssistantResponseContent({
  onTimestampClick,
  content,
  thinking,
  status = "complete",
  markdown = true,
  className = "",
  conversationId,
  messageId,
  allowSpatial = true,
}: AssistantResponseContentProps) {
  const { t } = useI18n();
  const parsed = useMemo(() => parseAssistantThinking(content), [content]);
  const answer = thinking === undefined ? parsed.answer : content;
  const visualParts = useMemo(() => splitInlineVisualsV2(answer), [answer]);
  const thinkingText = thinking ?? parsed.thinking;
  const showDisclosure = thinkingText.length > 0 || (thinking === undefined && parsed.hasThinking);
  const statusLabel = status === "running"
    ? t("assistant.thinkingInProgress")
    : status === "interrupted"
      ? t("assistant.thinkingInterrupted")
      : t("assistant.thinkingComplete");
  const bodyClassName = markdown
    ? `assistant-markdown leading-relaxed ${className}`.trim()
    : `text-sm leading-relaxed ${className}`.trim();

  return (
    <>
      {showDisclosure && (
        <details className="group mb-2 min-w-0 rounded-md border border-border bg-background/60">
          <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
            <Brain className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="font-medium text-foreground">{t("assistant.modelThinking")}</span>
            <span className="text-xs" aria-live="polite">{statusLabel}</span>
            <span className="ml-auto inline-flex items-center" aria-hidden="true">
              {status === "running" ? (
                <CircleNotch className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
              ) : status === "interrupted" ? (
                <span className="h-2 w-2 rounded-full bg-warning" />
              ) : (
                <Check className="h-3.5 w-3.5 text-success" weight="bold" />
              )}
              <CaretDown className="ml-1 h-3.5 w-3.5 transition-transform motion-reduce:transition-none group-open:rotate-180" />
            </span>
          </summary>
          <div className="border-t border-border px-3 py-2 text-sm">
            <ResponseBody content={thinkingText} markdown={markdown} className={bodyClassName} />
          </div>
        </details>
      )}
      {visualParts.map((part,index)=><Fragment key={index}>{part.type==='text'
        ? <ResponseBody isAnswer onTimestampClick={onTimestampClick} content={part.content} markdown={markdown} className={bodyClassName}/>
        : status === 'running' ? <span aria-busy="true">Drawing diagram…</span> : status === 'complete' && (allowSpatial || part.type !== 'spatial-demo') && <InlineDiagram part={part} partIndex={index} conversationId={conversationId} messageId={messageId} streaming={false} />
      }</Fragment>)}
    </>
  );
});
