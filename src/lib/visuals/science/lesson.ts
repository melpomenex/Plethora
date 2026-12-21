import { useSettingsStore } from "../../../stores/settingsStore";
import type { LessonVisual } from "../../ai/schemas/lessonVisual";
import { requestFor } from "./request";

// Called only at generation. Stored lessons remain readable regardless of the current policy.
export function admitLesson(visual: LessonVisual | undefined, question: string, context: string) {
  if (!visual || useSettingsStore.getState().settings.ai.spatial?.reviewMode === "strict") return;
  const r = requestFor(question);
  if (["text", "table", "svg", "3d"].includes(r.medium)) return;
  if (r.medium === "graph" && !["graph", "quadratic"].includes(visual.kind)) return;
  if (visual.kind === "incline") {
    const angles = requestFor(question, context).facts.filter((f) => f.unit === "°");
    if (angles.length === 1 && angles[0].value !== visual.angle) return;
    const rise = (question + " " + context).match(
      /(?:rise[s]?|uphill|higher) (?:to |on )?(?:the )?(left|right)/i
    );
    if (rise && visual.rise !== rise[1].toLowerCase()) return;
  }
  if (visual.kind === "sequence") {
    const indexes = visual.labels.map((l) => question.toLowerCase().indexOf(l.toLowerCase()));
    if (
      /then|followed by|→/i.test(question) &&
      indexes.every((i) => i >= 0) &&
      indexes.some((i, j) => j && indexes[j - 1] > i)
    )
      return;
  }
  return visual;
}
