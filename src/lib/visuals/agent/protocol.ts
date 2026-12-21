import { mediumFor } from "../science/request";
import { LESSON_VISUAL_PROMPT, parseLessonVisual, type LessonVisual } from "../../ai/schemas/lessonVisual";
import { DEFAULT_MAX_SVG_BYTES } from "../svg/sanitizer";
import type {
  AnnotatedFigureSpec,
  InteractiveVisualSpec,
  SceneGraphSpec,
  VisualArtifactPayload,
} from "../types";

import { textOnly, spatialInstruction, parameterEnvelope, parseInlineSpatialDemo } from "../three/inlineCatalog";

export const MAX_VISUALS_PER_RESPONSE = 4;
export const MAX_SVG_PAYLOAD_BYTES = DEFAULT_MAX_SVG_BYTES; // 256 KB
const MAX_V1_VISUAL_SIZE = 8192;
const MAX_DIAGRAM_JSON_BYTES = 512 * 1024;

export interface VisualPatchEnvelope {
  op: "patch";
  targetId: string;
  [key: string]: unknown;
}

export type InlineVisualPartV2 =
  | { type: "text"; content: string }
  | ({ type: "spatial-demo" } & ({ demoId: string } | { rawScene: string }))
  | { type: "visual"; visual?: LessonVisual; partial?: boolean }
  | {
      type: "visual-v2";
      format: "plethora-diagram" | "plethora-svg" | "plethora-visual";
      payload?: VisualArtifactPayload;
      patch?: VisualPatchEnvelope;
      title?: string;
      description?: string;
      partial?: boolean;
      error?: string;
    };

const FENCE_RE = /^ {0,3}(`{3,}|~{3,})([^\r\n]*)\r?\n?$/;
const V1_TAG_RE = /^\s*plethora-visual[ \t]*:?\s*$/i;
const V2_DIAGRAM_TAG_RE = /^\s*plethora-diagram[ \t]*:?\s*$/i;
const V2_SVG_TAG_RE = /^\s*plethora-svg(?:[ \t]+show-me)?[ \t]*:?\s*$/i;
const SPATIAL_TAG_RE = /^plethora-3d$/i;
const TAGGED_OPEN_RE = /<plethora-diagram>/i;
const TAGGED_CLOSE_RE = /<\/plethora-diagram>/i;
const TAGGED_SVG_OPEN_RE = /<plethora-svg>/i;
const TAGGED_SVG_CLOSE_RE = /<\/plethora-svg>/i;

const textEncoder = new TextEncoder();

function byteLength(text: string): number {
  return textEncoder.encode(text).byteLength;
}

/** Find a complete JSON object without treating braces inside strings as structural. */
function balancedObjectLength(text: string, maxChars: number): number {
  let depth = 0;
  let quoted = false;
  let escaped = false;
  const limit = Math.min(text.length, maxChars);
  for (let i = 0; i < limit; i++) {
    const ch = text[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') quoted = false;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}" && --depth === 0) {
      return i + 1;
    }
  }
  return -1;
}

/** Find a complete <svg>...</svg> element, respecting comments and nested <svg> tags. */
function balancedSvgLength(text: string, maxChars: number): number {
  const limit = Math.min(text.length, maxChars);
  let depth = 0;
  let i = 0;
  while (i < limit) {
    const nextLt = text.indexOf("<", i);
    if (nextLt === -1 || nextLt >= limit) return -1;
    if (text.startsWith("<!--", nextLt)) {
      const commentEnd = text.indexOf("-->", nextLt + 4);
      if (commentEnd === -1 || commentEnd + 3 > limit) return -1;
      i = commentEnd + 3;
      continue;
    }
    if (/^<\/svg\s*>/i.test(text.slice(nextLt, Math.min(limit, nextLt + 32)))) {
      const closeGt = text.indexOf(">", nextLt);
      if (closeGt === -1 || closeGt >= limit) return -1;
      depth--;
      if (depth === 0) return closeGt + 1;
      i = closeGt + 1;
      continue;
    }
    if (/^<svg(?=[\s/>])/i.test(text.slice(nextLt, Math.min(limit, nextLt + 8)))) {
      let j = nextLt + 4;
      let quote: string | undefined;
      while (j < limit) {
        const ch = text[j];
        if (quote) {
          if (ch === quote) quote = undefined;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === ">") {
          break;
        }
        j++;
      }
      if (j >= limit) return -1;
      let k = j - 1;
      while (k > nextLt && /\s/.test(text[k])) k--;
      const selfClosing = text[k] === "/";
      if (selfClosing) {
        if (depth === 0) return j + 1;
      } else {
        depth++;
      }
      i = j + 1;
      continue;
    }
    i = nextLt + 1;
  }
  return -1;
}

function parseV1Payload(payload: string): LessonVisual | undefined {
  if (payload.length > MAX_V1_VISUAL_SIZE) return undefined;
  try {
    return parseLessonVisual(JSON.parse(payload));
  } catch {
    return undefined;
  }
}

/** Expand fully connected adjacent layers once, before persistence and editing. */
function expandLayers(data: Record<string, unknown>): SceneGraphSpec | undefined {
  const { layers, direction = "LR" } = data;
  if (!Array.isArray(layers) || layers.length < 2 || layers.length > 8 ||
      (direction !== "LR" && direction !== "TB") ||
      Object.keys(data).some(key => !["kind","title","description","layers","direction"].includes(key))) return;
  const objects: SceneGraphSpec["objects"] = [];
  const connections: NonNullable<SceneGraphSpec["connections"]> = [];
  let previous: string[] = [];
  for (const [layer, labels] of layers.entries()) {
    if (!Array.isArray(labels) || !labels.length || labels.length > 12 ||
        objects.length + labels.length > 48 || connections.length + previous.length * labels.length > 128) return;
    const current: string[] = [];
    for (const [index, label] of labels.entries()) {
      if (typeof label !== "string" || !label.trim() || label.length > 80) return;
      const id = "layer" + layer + "_" + index;
      objects.push({ id, layer, label, type: label.length <= 3 ? "circle" : "roundedRect" });
      current.push(id);
      for (const from of previous) connections.push({ from, to: id, arrowEnd: true, curve: "straight" });
    }
    previous = current;
  }
  return { objects, connections, direction, title: typeof data.title === "string" ? data.title : undefined };
}

function parseDiagramEnvelope(raw: string): {
  payload?: VisualArtifactPayload;
  patch?: VisualPatchEnvelope;
  title?: string;
  description?: string;
  error?: string;
} {
  if (byteLength(raw) > MAX_DIAGRAM_JSON_BYTES) {
    return { error: "Diagram JSON payload exceeds size limit." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Invalid JSON in plethora-diagram block." };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { error: "plethora-diagram payload must be a JSON object." };
  }

  const obj = parsed as Record<string, unknown>;
  const title = typeof obj.title === "string" ? obj.title : undefined;
  const description = typeof obj.description === "string" ? obj.description : undefined;

  if (obj.op === "patch" && typeof obj.targetId === "string" && obj.targetId.trim()) {
    return {
      patch: {
        ...obj,
        op: "patch",
        targetId: obj.targetId.trim(),
      },
      title,
      description,
    };
  }

  if (obj.kind === "svg" && typeof obj.svg === "string") {
    if (byteLength(obj.svg) > MAX_SVG_PAYLOAD_BYTES) {
      return { error: "SVG payload exceeds 256 KB limit." };
    }
    return {
      payload: { kind: "svg", svg: obj.svg },
      title,
      description,
    };
  }

  if (obj.kind === "layers") {
    const scene = expandLayers(obj);
    return scene ? { payload: { kind: "scene", scene }, title, description }
      : { error: "Expected 2–8 dense layers with up to 12 labels each, 48 nodes and 128 links." };
  }

  if (obj.kind === "scene") {
    const scene =
      obj.scene && typeof obj.scene === "object"
        ? (obj.scene as SceneGraphSpec)
        : Array.isArray(obj.objects)
          ? (obj as unknown as SceneGraphSpec)
          : undefined;
    if (!scene || !Array.isArray(scene.objects)) {
      return { error: "Scene diagram must include an objects array." };
    }
    return {
      payload: { kind: "scene", scene },
      title: title ?? scene.title,
      description: description ?? scene.description,
    };
  }

  if (obj.kind === "interactive") {
    const interactive =
      obj.interactive && typeof obj.interactive === "object"
        ? (obj.interactive as InteractiveVisualSpec)
        : (obj as unknown as InteractiveVisualSpec);
    if (!interactive || typeof interactive.title !== "string") {
      return { error: "Interactive diagram must include a spec with title." };
    }
    return {
      payload: { kind: "interactive", interactive },
      title: title ?? interactive.title,
      description: description ?? interactive.description,
    };
  }

  if (obj.kind === "annotated-figure") {
    const annotatedFigure =
      obj.annotatedFigure && typeof obj.annotatedFigure === "object"
        ? (obj.annotatedFigure as AnnotatedFigureSpec)
        : undefined;
    if (!annotatedFigure || typeof annotatedFigure.imageDataUrl !== "string") {
      return { error: "Annotated figure must include imageDataUrl." };
    }
    return {
      payload: { kind: "annotated-figure", annotatedFigure },
      title,
      description,
    };
  }

  if (obj.kind === "specialized" && obj.specialized) {
    const specialized = parseLessonVisual(obj.specialized);
    if (!specialized) {
      return { error: "Invalid specialized LessonVisual payload." };
    }
    return {
      payload: { kind: "specialized", specialized },
      title,
      description,
    };
  }

  // Also allow direct LessonVisual inside plethora-diagram
  const directLesson = parseLessonVisual(obj);
  if (directLesson) {
    return {
      payload: { kind: "specialized", specialized: directLesson },
      title,
      description,
    };
  }

  return { error: "Unrecognized plethora-diagram payload kind." };
}

function parseSvgFencePayload(raw: string): {
  payload?: VisualArtifactPayload;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: "Empty plethora-svg block." };
  }
  if (byteLength(trimmed) > MAX_SVG_PAYLOAD_BYTES) {
    return { error: "SVG payload exceeds 256 KB limit." };
  }
  const svgMatch = /<svg\b[\s\S]*<\/svg>/i.exec(trimmed);
  const svg = svgMatch ? svgMatch[0] : /<svg\b/i.test(trimmed) ? trimmed : "";
  if (!svg) {
    return { error: "plethora-svg block must contain an <svg> element." };
  }
  return { payload: { kind: "svg", svg } };
}

/**
 * Recover only a single explicit uphill direction for incline visuals,
 * preserving v1 behavior for both `visual` and `visual-v2` specialized inclines.
 */
export function alignSingleInclineV2(parts: InlineVisualPartV2[]): InlineVisualPartV2[] {
  const inclineCount = parts.filter(
    (part) =>
      (part.type === "visual" && part.visual?.kind === "incline") ||
      (part.type === "visual-v2" &&
        part.payload?.kind === "specialized" &&
        part.payload.specialized.kind === "incline")
  ).length;

  if (inclineCount !== 1) return parts;

  const directions = new Set<"left" | "right">();
  for (const part of parts) {
    if (part.type !== "text") continue;
    let code: { char: string; length: number } | undefined;
    const prose = part.content
      .split(/(?<=\n)/)
      .filter((line) => {
        const marker = FENCE_RE.exec(line);
        if (!code && marker) {
          code = { char: marker[1][0], length: marker[1].length };
          return false;
        }
        if (!code) return true;
        if (
          marker &&
          marker[1][0] === code.char &&
          marker[1].length >= code.length &&
          !marker[2].trim()
        ) {
          code = undefined;
        }
        return false;
      })
      .join("")
      .replace(/\*\*|__|[`*_]/g, "");

    for (const match of prose.matchAll(
      /\b(?:ramp|slope|incline)\s+(?:(?:that|which)\s+)?ris(?:es|ing)\s+(?:uphill\s+|upward\s+)?(?:to(?:wards?)?\s+)?(?:the\s+)?(left|right)\b/gi
    )) {
      directions.add(match[1].toLowerCase() as "left" | "right");
    }
  }

  return parts.map((part) => {
    if (part.type === "visual" && part.visual?.kind === "incline") {
      const visual = part.visual;
      if (directions.size > 1 && !visual.rise) return { ...part, visual: undefined };
      if (directions.size !== 1) return part;
      const [rise] = directions;
      if (visual.rise && visual.rise !== rise) return { ...part, visual: undefined };
      return visual.rise ? part : { ...part, visual: { ...visual, rise } };
    }

    if (
      part.type === "visual-v2" &&
      part.payload?.kind === "specialized" &&
      part.payload.specialized.kind === "incline"
    ) {
      const visual = part.payload.specialized;
      if (directions.size > 1 && !visual.rise) {
        return { ...part, payload: undefined, error: "Ambiguous incline direction." };
      }
      if (directions.size !== 1) return part;
      const [rise] = directions;
      if (visual.rise && visual.rise !== rise) {
        return { ...part, payload: undefined, error: "Incline direction contradicts prose." };
      }
      if (visual.rise) return part;
      return {
        ...part,
        payload: { kind: "specialized", specialized: { ...visual, rise } },
      };
    }

    return part;
  });
}

/**
 * Splits model output into text and inline visual parts.
 * 100% backward-compatible with `plethora-visual` v1 blocks, and adds support for:
 * - ```plethora-diagram\n{...}\n```
 * - ```plethora-svg\n<svg ...>...</svg>\n```
 * - a `show-me` modifier on a legacy `plethora-svg` fence (ignored; renders inline)
 * - a `plethora-3d` fence selecting a vetted interactive scene
 * - <plethora-diagram>...</plethora-diagram>
 * - bare `plethora-diagram` / `plethora-visual` followed by a balanced JSON object
 *
 * Ordinary ```svg``` or ```json``` code examples are never converted into diagrams.
 */
export function splitInlineVisualsV2(text: string): InlineVisualPartV2[] {
  if (!/plethora-(?:visual|diagram|svg|3d)/i.test(text)) {
    return [{ type: "text", content: text }];
  }

  const parts: InlineVisualPartV2[] = [];
  const lines = text.split(/(?<=\n)/);
  const offsets: number[] = [0];
  for (const line of lines) {
    offsets.push(offsets[offsets.length - 1] + line.length);
  }

  let start = 0;
  let seen = 0;
  let hasSpatialDemo = false;
  let ordinary: { char: string; length: number } | undefined;

  const pushTextUpTo = (charOffset: number) => {
    if (start < charOffset) {
      parts.push({ type: "text", content: text.slice(start, charOffset) });
    }
  };

  const addV1 = (index: number, end: number, payload?: string, partial = false) => {
    pushTextUpTo(offsets[index]);
    if (seen++ < MAX_VISUALS_PER_RESPONSE) {
      parts.push({
        type: "visual",
        visual: payload === undefined ? undefined : parseV1Payload(payload),
        partial,
      });
    }
    start = end;
  };

  const addV2 = (
    startOffset: number,
    endOffset: number,
    format: "plethora-diagram" | "plethora-svg",
    rawPayload?: string,
    partial = false
  ) => {
    pushTextUpTo(startOffset);
    if (seen++ < MAX_VISUALS_PER_RESPONSE) {
      if (partial || rawPayload === undefined) {
        parts.push({ type: "visual-v2", format, partial: true });
      } else if (format === "plethora-svg") {
        const parsed = parseSvgFencePayload(rawPayload);
        parts.push({
          type: "visual-v2",
          format,
          payload: parsed.payload,
          error: parsed.error,
          partial: false,
        });
      } else {
        const parsed = parseDiagramEnvelope(rawPayload);
        parts.push({
          type: "visual-v2",
          format,
          payload: parsed.payload,
          patch: parsed.patch,
          title: parsed.title,
          description: parsed.description,
          error: parsed.error,
          partial: false,
        });
      }
    }
    start = endOffset;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const marker = FENCE_RE.exec(line);

    if (ordinary) {
      if (
        marker &&
        marker[1][0] === ordinary.char &&
        marker[1].length >= ordinary.length &&
        !marker[2].trim()
      ) {
        ordinary = undefined;
      }
      continue;
    }

    if (marker) {
      const info = marker[2].trim();
      let from = i + 1;
      while (from < lines.length && !lines[from].trim()) from++;
      const firstNonEmpty = lines[from] ?? "";
      const allowTaggedInside = !info || info.toLowerCase() === "json";
      const allowSvgTaggedInside = !info || /^(?:xml|svg)$/i.test(info);

      const isV1 = V1_TAG_RE.test(info) || (allowTaggedInside && V1_TAG_RE.test(firstNonEmpty));
      const isV2Diagram =
        V2_DIAGRAM_TAG_RE.test(info) || (allowTaggedInside && V2_DIAGRAM_TAG_RE.test(firstNonEmpty));
      const svgTag =
        V2_SVG_TAG_RE.test(info) || (allowSvgTaggedInside && V2_SVG_TAG_RE.test(firstNonEmpty));
      const isSpatial = SPATIAL_TAG_RE.test(info);

      if (isV1 || isV2Diagram || svgTag || isSpatial) {
        const taggedInside =
          (isV1 && !V1_TAG_RE.test(info)) ||
          (isV2Diagram && !V2_DIAGRAM_TAG_RE.test(info)) ||
          (svgTag && !V2_SVG_TAG_RE.test(info));
        const body = taggedInside ? from + 1 : i + 1;

        let close = body;
        while (close < lines.length) {
          const end = FENCE_RE.exec(lines[close]);
          if (
            end &&
            end[1][0] === marker[1][0] &&
            end[1].length >= marker[1].length &&
            !end[2].trim()
          ) {
            break;
          }
          close++;
        }

        const isPartial = close === lines.length;
        const endOffset = offsets[Math.min(lines.length, close + 1)];
        const rawBody = !isPartial ? text.slice(offsets[body], offsets[close]) : undefined;

        if (isV1) {
          const count = offsets[close] - offsets[body];
          addV1(
            i,
            endOffset,
            !isPartial && count <= MAX_V1_VISUAL_SIZE ? rawBody : undefined,
            isPartial
          );
        } else if (isSpatial) {
          // Invalid or partial 3D content never shows a misleading action or raw JSON.
          pushTextUpTo(offsets[i]);
          start = endOffset;
          const demoId = parseInlineSpatialDemo(rawBody);
          // Shape/size prefilter only; the disclosure offers a button after the
          // bounded scene compiler accepts the payload.
          const rawScene = rawBody?.trim();
          const candidate = rawScene && rawScene.length <= 32768 && (/^\{\s*"scene"\s*:/.test(rawScene)||parameterEnvelope(rawScene));
          if ((demoId || candidate) && !hasSpatialDemo && seen < MAX_VISUALS_PER_RESPONSE) {
            hasSpatialDemo = true;
            seen++;
            if (demoId) parts.push({ type: "spatial-demo", demoId });
            else if (rawScene) parts.push({ type: "spatial-demo", rawScene });
          }
        } else if (svgTag) {
          addV2(offsets[i], endOffset, "plethora-svg", rawBody, isPartial);
        } else {
          addV2(offsets[i], endOffset, "plethora-diagram", rawBody, isPartial);
        }

        i = close;
      } else {
        ordinary = { char: marker[1][0], length: marker[1].length };
      }
      continue;
    }

    // Tagged fallback: <plethora-diagram>...</plethora-diagram>
    const tagOpenMatch = TAGGED_OPEN_RE.exec(line);
    if (tagOpenMatch) {
      const openOffset = offsets[i] + tagOpenMatch.index;
      const contentStart = openOffset + tagOpenMatch[0].length;
      const rest = text.slice(contentStart);
      const tagCloseMatch = TAGGED_CLOSE_RE.exec(rest);
      if (!tagCloseMatch) {
        addV2(openOffset, text.length, "plethora-diagram", undefined, true);
        break;
      }
      const rawBody = rest.slice(0, tagCloseMatch.index).trim();
      const closeEndOffset = contentStart + tagCloseMatch.index + tagCloseMatch[0].length;
      addV2(openOffset, closeEndOffset, "plethora-diagram", rawBody, false);
      while (i + 1 < lines.length && offsets[i + 1] < closeEndOffset) i++;
      continue;
    }

    // Tagged fallback: <plethora-svg>...</plethora-svg>
    const svgTagOpenMatch = TAGGED_SVG_OPEN_RE.exec(line);
    if (svgTagOpenMatch) {
      const openOffset = offsets[i] + svgTagOpenMatch.index;
      const contentStart = openOffset + svgTagOpenMatch[0].length;
      const rest = text.slice(contentStart);
      const tagCloseMatch = TAGGED_SVG_CLOSE_RE.exec(rest);
      if (!tagCloseMatch) {
        addV2(openOffset, text.length, "plethora-svg", undefined, true);
        break;
      }
      const rawBody = rest.slice(0, tagCloseMatch.index).trim();
      const closeEndOffset = contentStart + tagCloseMatch.index + tagCloseMatch[0].length;
      addV2(openOffset, closeEndOffset, "plethora-svg", rawBody, false);
      while (i + 1 < lines.length && offsets[i + 1] < closeEndOffset) i++;
      continue;
    }

    // Bare marker fallback: `plethora-visual` or `plethora-diagram` followed by JSON object,
    // or `plethora-svg` followed by an `<svg>...</svg>` element.
    const isBareV1 = V1_TAG_RE.test(line);
    const isBareV2 = V2_DIAGRAM_TAG_RE.test(line);
    const isBareSvg = V2_SVG_TAG_RE.test(line);
    if (isBareSvg) {
      let body = i + 1;
      while (body < lines.length && !lines[body].trim()) body++;
      const startMatch = /^(\s*)<svg(?=[\s/>])/i.exec(lines[body] ?? "");
      if (!startMatch) continue;
      const first = offsets[body] + startMatch[1].length;
      const length = balancedSvgLength(text.slice(first, first + MAX_SVG_PAYLOAD_BYTES), MAX_SVG_PAYLOAD_BYTES);
      if (length < 0) {
        addV2(offsets[i], text.length, "plethora-svg", undefined, true);
        break;
      }
      const end = first + length;
      const rawSvg = text.slice(first, end);
      addV2(offsets[i], end, "plethora-svg", rawSvg, false);
      i = body;
      while (i + 1 < lines.length && offsets[i + 1] < end) i++;
      continue;
    }
    if (isBareV1 || isBareV2) {
      let body = i + 1;
      while (body < lines.length && !lines[body].trim()) body++;
      if (!(lines[body] ?? "").trimStart().startsWith("{")) continue;
      const first = offsets[body] + lines[body].indexOf("{");
      const maxLen = isBareV1 ? MAX_V1_VISUAL_SIZE : MAX_DIAGRAM_JSON_BYTES;
      const length = balancedObjectLength(text.slice(first, first + maxLen), maxLen);
      if (length < 0) {
        if (isBareV1) addV1(i, text.length, undefined, true);
        else addV2(offsets[i], text.length, "plethora-diagram", undefined, true);
        break;
      }
      const end = first + length;
      const rawJson = text.slice(first, end);
      if (isBareV1) addV1(i, end, rawJson, false);
      else addV2(offsets[i], end, "plethora-diagram", rawJson, false);
      i = body;
      while (i + 1 < lines.length && offsets[i + 1] < end) i++;
    }
  }

  if (start < text.length) {
    parts.push({ type: "text", content: text.slice(start) });
  }

  return alignSingleInclineV2(parts);
}

export interface UniversalVisualInstructionOptions {
  question?:string;
  /** Highlighted selection or surrounding source excerpt used to infer the best visual medium and hints when the question itself is brief (e.g. "visualize this"). */
  sourceContext?: string;
  includeFullSchema?: boolean;
  activeArtifacts?: Array<{ id: string; title: string; kind: string }>;
}

const GENERIC_VISUAL_REQUEST_RE = /\b(visuali[sz]e|draw|diagram|sketch|illustrate|chart|3[- ]?d(?:\s+viz|\s+visual(?:i[sz]ation)?|\s+model|\s+scene)?|svg|highlighted|selected|selection|excerpt|passage|this)\b/i;

export function buildUniversalVisualInstruction(
  options?: UniversalVisualInstructionOptions
): string {
  const question = options?.question ?? "";
  if(mediumFor(question)==="table")return "Use a Markdown table. No visual blocks.";
  if (textOnly(question)) return "Use prose only. No visual blocks.";
  const contextSnippet = options?.sourceContext?.trim().slice(0, 1600) ?? "";
  const inferText =
    contextSnippet && GENERIC_VISUAL_REQUEST_RE.test(question)
      ? `${question}\n${contextSnippet}`
      : question;
  const graph = /\b(flowcharts?|architecture|pipelines?|networks?|state machine|trees?|workflow|process diagram|dependencies|decision diagram|feedback loop|directed graph)\b/i.test(inferText);
  const plot = /\b(plot|graph of|piecewise|function graph|interference)\b/i.test(inferText);
  const routing: Record<string,string> = {
    svg: "Use only plethora-svg for diagrams.",
    flat: "Use a flat representation. Do not output 3D.",
    graph: "Use a calibrated flat graph.",
    "3d": "Use plethora-3d for the requested model. If unavailable, explain the limitation.",
  };
  const sections: string[] = [
    routing[mediumFor(question)] ?? "",
    "Include a relevant inline visual in the first answer when it makes a spatial, quantitative, structural, or procedural concept clearer. Do not wait for an explicit request to draw. Respect requests for text only or for no spoilers, and omit a visual that would be guesswork or unsupported by the active sources.",
    "Use at most 4 visuals per response. Choose the simplest format that accurately conveys the concept:",
    "1) Direct SVG in a triple-backtick fenced block:\n```plethora-svg\n<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 640 400\">...</svg>\n```\nMax 256 KB, no <script> or external URLs. Never emit raw unfenced <svg> or a bare `plethora-svg` label without triple backticks, and omit blank lines between SVG elements. Leave >=32px outer padding, keep labels concise and non-overlapping (≤6 primary callouts outside shapes), and draw separate directional arrows for opposing flows.",
    "Render SVG inline immediately after the paragraph it illustrates. Use plain `plethora-svg` for every SVG.",
    graph && !/\b(?:raw svg|3d)\b/i.test(question)
      ? 'Prefer automatic SVG layout in `plethora-diagram`. Use {"kind":"scene","title":"...","direction":"TB","objects":[{"id":"a","type":"diamond","label":"Ready?"},{"id":"b","type":"roundedRect","label":"Proceed"}],"connections":[{"from":"a","to":"b","label":"Yes","arrowEnd":true}]}. Use unique IDs, omit positions and sizes. Self-loops and feedback edges are supported.'
      : spatialInstruction(inferText),
    graph && /fully connected|dense layer|neural network/i.test(question) && !/\b(?:raw svg|3d)\b/i.test(question)
      ? 'For all-to-all links between consecutive layers use `plethora-diagram` {"kind":"layers","title":"...","layers":[["X1","X2"],["H1","H2"],["Y"]]}. Use the requested labels and counts. Max 8 layers, 12 nodes per layer, 48 nodes and 128 links overall.'
      : "",
    plot && !graph && !/\b(?:3d|svg)\b/i.test(question)
      ? 'For scalar trends use `plethora-diagram` with {"kind":"interactive","interactive":{"kind":"function-plot","title":"...","parameters":[{"name":"a","label":"Gain","min":0,"max":2,"step":0.1,"defaultValue":1}],"domain":[-3,3],"range":[-2,2],"series":[{"id":"f","label":"f","expression":"a*sin(x)"}]}}. Piecewise iflt(x,cut,left,right).'
      : "",
    "Use strongly contrasting labels and strokes. Transparent SVGs are shown on white; if you draw light marks, put an explicit solid dark background behind them.",
    "2) Structured diagram JSON in a fenced block tagged `plethora-diagram`: `{ \"kind\": \"scene\" | \"interactive\" | \"specialized\", ... }` or `{ \"op\": \"patch\", \"targetId\": \"...\", ... }` to update an existing diagram.",
    `3) Legacy compact visual in a fenced block tagged \`plethora-visual\`: ${LESSON_VISUAL_PROMPT.replace('Optional field "visual": ', "Each block must contain ")}`,
    "Keep ordinary ```svg``` or ```json``` code examples in standard language tags so they remain code blocks.",
  ];

  if (options?.activeArtifacts && options.activeArtifacts.length > 0) {
    const summary = options.activeArtifacts
      .map((a) => `- id="${a.id}" (${a.kind}): "${a.title}"`)
      .join("\n");
    sections.push(
      `Active diagrams in this conversation (you may update them via plethora-diagram with {"op":"patch","targetId":"..."}):\n${summary}`
    );
  }

  if (options?.includeFullSchema) {
    sections.push(
      [
        "Scene schema example: {\"kind\":\"scene\",\"title\":\"...\",\"direction\":\"LR\",\"objects\":[{\"id\":\"a\",\"type\":\"roundedRect\",\"label\":\"Input\"},{\"id\":\"b\",\"type\":\"roundedRect\",\"label\":\"Output\",\"position\":{\"rightOf\":\"a\",\"gap\":48}}],\"connections\":[{\"from\":\"a\",\"to\":\"b\",\"arrowEnd\":true}]}",
        "Interactive schema example: {\"kind\":\"interactive\",\"title\":\"Wave\",\"interactive\":{\"kind\":\"function-plot\",\"title\":\"Sine Wave\",\"parameters\":[{\"name\":\"A\",\"label\":\"Amplitude\",\"min\":0.5,\"max\":3,\"step\":0.1,\"defaultValue\":1}],\"domain\":[-6.28,6.28],\"range\":[-3.5,3.5],\"series\":[{\"id\":\"s1\",\"label\":\"A*sin(x)\",\"expression\":\"A*sin(x)\"}]}}",
        "Patch schema example: {\"op\":\"patch\",\"targetId\":\"artifact-1\",\"add_objects\":[...],\"update_objects\":[...],\"remove_objects\":[...],\"add_connections\":[...]}",
      ].join("\n")
    );
  }

  return sections.filter(Boolean).join("\n\n");
}
