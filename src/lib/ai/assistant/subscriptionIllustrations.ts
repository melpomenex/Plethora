import { drawWithAntigravity } from "../antigravityDiagrams";
import { splitInlineVisualsV2 } from "../../visuals/agent/protocol";

export const DRAW_MARKER = "[plethora-draw-diagram]";
export const SUBSCRIPTION_ILLUSTRATION_INSTRUCTION = [
  "OPTIONAL ILLUSTRATION: Write a complete answer in text first. If an explanatory static diagram would materially improve understanding and the current question makes sense entirely by itself, put " + DRAW_MARKER + " alone on the final line instead of generating that diagram yourself.",
  "Use this for explanatory spatial relationships, mechanisms, or systems; omit it for simple factual answers, ordinary prose, unrelated decoration, or questions that depend on previous turns or sources. Keep built-in specialized or interactive visuals when they are a better fit. Do not emit both a visual and the marker. Do not mention the marker to the learner.",
].join("\n");

export function readIllustrationIntent(answer: string, streaming = false) {
  const lines = answer.split("\n");
  let lastNonempty = lines.length - 1;
  while (lastNonempty >= 0 && !lines[lastNonempty].trim()) lastNonempty--;
  const last = lines[lastNonempty]?.trim() ?? "";
  const requested = last === DRAW_MARKER && lastNonempty > 0;
  const text = lines.filter((line, index) => {
    const visible = line.trim();
    return visible !== DRAW_MARKER &&
      !(index === lastNonempty && visible.length > 0 &&
        (streaming || visible.startsWith("[plethora-")) && DRAW_MARKER.startsWith(visible));
  }).join("\n");
  return { requested, answer: text === answer ? answer : text.trimEnd() };
}

export async function trySubscriptionIllustration(
  answer: string,
  requested: boolean,
  question: string | undefined,
  parentSignal: AbortSignal | undefined,
  isEnabled: () => boolean,
  draw = drawWithAntigravity,
  budgetMs = 30_000,
): Promise<string> {
  if (!requested || !question || !answer.trim() || parentSignal?.aborted || !isEnabled() ||
    splitInlineVisualsV2(answer).some((part) => part.type !== "text")) return answer;

  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timeout = setTimeout(cancel, budgetMs);
  parentSignal?.addEventListener("abort", cancel, { once: true });
  try {
    const cancelled = new Promise<undefined>((resolve) => controller.signal.addEventListener("abort", () => resolve(undefined), { once: true }));
    const illustration = await Promise.race([draw(question, crypto.randomUUID(), controller.signal), cancelled]);
    return illustration && !controller.signal.aborted && isEnabled() ? answer.trimEnd() + "\n\n" + illustration : answer;
  } catch {
    // The configured model answered successfully. An optional diagram must
    // never replace that answer with a second provider's error.
    return answer;
  } finally {
    clearTimeout(timeout);
    parentSignal?.removeEventListener("abort", cancel);
  }
}
