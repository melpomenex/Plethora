import type { LessonVisual } from "../schemas/lessonVisual";
import {
  buildUniversalVisualInstruction,
  splitInlineVisualsV2,
} from "../../visuals/agent/protocol";

export const INLINE_VISUAL_INSTRUCTION = buildUniversalVisualInstruction();

export type InlineVisualPart =
  | { type: "text"; content: string }
  | { type: "visual"; visual?: LessonVisual; partial?: boolean };

const MAX_LEGACY_INLINE_VISUALS = 2;

export function splitInlineVisuals(text: string): InlineVisualPart[] {
  const v2Parts = splitInlineVisualsV2(text);
  const parts: InlineVisualPart[] = [];
  let visualCount = 0;

  for (const part of v2Parts) {
    if (part.type === "text") {
      parts.push(part);
      continue;
    }
    if (part.type === "spatial-demo") continue;
    if (visualCount >= MAX_LEGACY_INLINE_VISUALS) continue;
    visualCount++;
    if (part.type === "visual") {
      parts.push({
        type: "visual",
        visual: part.visual,
        partial: part.partial,
      });
    } else {
      parts.push({
        type: "visual",
        visual: part.payload?.kind === "specialized" ? part.payload.specialized : undefined,
        partial: part.partial,
      });
    }
  }

  return parts;
}
