import { ensureCloudAiDisclosure } from "../privacy/cloudAiDisclosure";
import { invokeCommand, isTauri, isNativeMobile } from "../tauri";
import { sanitizeSvg } from "../visuals/svg/sanitizer";

export interface AntigravityPlanStatus {
  weeklyRemaining: number | null;
  shortWindowRemaining: number | null;
}

export interface AntigravityDiagramModel {
  id: string;
  label: string;
}

export interface AntigravityDiagramModelCatalog extends AntigravityPlanStatus {
  models: AntigravityDiagramModel[];
  defaultModel: string | null;
}

// Intentionally outside the synced settings document: this model is specific
// to an installed CLI and account on this device. No credentials are stored.
const DIAGRAM_MODEL_KEY = "plethora-antigravity-diagram-model";

export function readAntigravityDiagramModel(): string {
  try { return localStorage.getItem(DIAGRAM_MODEL_KEY) ?? ""; }
  catch { return ""; }
}

export function saveAntigravityDiagramModel(id: string) {
  if (id) localStorage.setItem(DIAGRAM_MODEL_KEY, id);
  else localStorage.removeItem(DIAGRAM_MODEL_KEY);
}

export function listAntigravityDiagramModels(): Promise<AntigravityDiagramModelCatalog> {
  return invokeCommand<AntigravityDiagramModelCatalog>("antigravity_diagram_models");
}

export function hasAntigravityDesktop(): boolean {
  return isTauri() && !isNativeMobile() && /Linux|Mac/i.test(navigator.userAgent);
}

export function checkAntigravityPlan(): Promise<AntigravityPlanStatus> {
  return invokeCommand<AntigravityPlanStatus>("antigravity_plan_status");
}

export function antigravityError(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const known: Record<string, string> = {
    missing: "Install the official Antigravity CLI, sign in with your personal Google Account, then try again.",
    sign_in: "Open Antigravity and sign in with your personal Google Account, then try again.",
    billing_mode: "Antigravity has a separate billing or custom model configuration. Switch it to your Google Account plan to connect here.",
    plan_unverified: "Plethora couldn’t verify your Antigravity plan quota. Check that the CLI is up to date and signed into your personal Google Account.",
    models_unavailable: "No eligible Gemini diagram models were listed. Check that the CLI is up to date.",
    model_unavailable: "This Gemini model is no longer available in Antigravity. Choose another model in AI Settings.",
    model_default_unverified: "Plethora couldn’t verify your CLI default as an eligible Gemini model. Choose a model in AI Settings.",
    quota: "Your Gemini quota in Antigravity has run out. Check the reset time in Antigravity. No fallback was used.",
    startup_extensions: "This Antigravity setup has startup extensions that Plethora can’t safely isolate. Turn off startup hooks, plugins, or eager MCP tools in Antigravity to use diagrams here.",
    configuration: "Plethora couldn’t verify the Antigravity CLI configuration.",
    timeout: "Antigravity didn’t finish in time. Your question is still here.",
    busy: "An Antigravity diagram is already running.",
    invalid_prompt: "Enter a shorter, nonempty question.",
    empty: "Antigravity didn’t return a usable SVG. Try a more specific diagram request.",
    cancelled: "Stopped.",
  };
  return Object.entries(known).find(([code]) => message === code || message.endsWith(": " + code))?.[1] ??
    "Couldn’t complete the Antigravity request. Check your CLI setup and try again. No fallback was used.";
}

/** A single fenced vector is the only model artifact accepted by this route. */
export function normalizeAntigravitySvg(response: string): string {
  const fenced = response.match(/(?:^|\n)[ \t]*```(?:plethora-svg|svg)[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```(?=\s|$)/i)?.[1];
  const svg = fenced ?? (/^<svg[\s>]/i.test(response.trim()) ? response.trim() : "");
  if (!svg) throw new Error("empty");
  const checked = sanitizeSvg(svg);
  if (!checked.valid || !checked.sanitizedSvg) throw new Error("empty");
  return "Generated with your Google Antigravity plan.\n\n```plethora-svg\n" + checked.sanitizedSvg + "\n```";
}

export async function drawWithAntigravity(question: string, requestId: string, signal: AbortSignal): Promise<string> {
  if (signal.aborted) return Promise.reject(new Error("cancelled"));
  const model = readAntigravityDiagramModel();
  if (!await ensureCloudAiDisclosure({
    featureClass: "ai_actions", provider: "antigravity", model, signal, purpose: "automatic diagram",
  })) throw new Error("Diagram permission required.");
  const cancel = () => { void invokeCommand("antigravity_cancel", { requestId }).catch(() => {}); };
  signal.addEventListener("abort", cancel, { once: true });
  const prompt = "Draw one accurate teaching diagram for the learner’s question. Return a single fenced svg block, with a viewBox and readable labels. Use SVG shapes, text and arrows only; no external resources, markup outside the SVG, scripts or tools. Use reasonable contrast on a solid background. Do not open files or web pages.\n\nLearner question:\n" + question;
  return invokeCommand<string>("antigravity_draw", { requestId, prompt, ...(model ? { model } : {}) }).then(normalizeAntigravitySvg)
    .finally(() => signal.removeEventListener("abort", cancel));
}
