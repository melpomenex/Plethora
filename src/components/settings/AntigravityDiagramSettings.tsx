import { useEffect, useId, useMemo, useRef, useState, type ComponentPropsWithoutRef } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { Button } from "../md3/Button";
import { SettingsSection } from "./SettingsPage";
import { AntigravityChatDialog } from "../assistant/AntigravityChatDialog";
import { setAntigravityChatEnabled, supportsAntigravityChat, useAntigravityChatEnabled } from "../../lib/ai/antigravityChat";
import { useLLMProvidersStore } from "../../stores/llmProvidersStore";
import { useSettingsStore } from "../../stores/settingsStore";
import {
  antigravityError, hasAntigravityDesktop, listAntigravityDiagramModels, readAntigravityDiagramModel,
  saveAntigravityDiagramModel, type AntigravityDiagramModel, type AntigravityDiagramModelCatalog,
} from "../../lib/ai/antigravityDiagrams";

type Role = "" | "chat" | "diagram" | "both";
const field = "min-h-11 w-full min-w-0 appearance-none rounded-md border border-border bg-background px-3 pe-9 text-sm text-foreground";
const EFFORT_NAMES: Record<string, string> = { low: "Low", medium: "Medium", high: "High", xhigh: "Extra High", extra: "Extra", max: "Max", none: "None" };

function variant(model: AntigravityDiagramModel) {
  const suffix = model.id.match(/-(low|medium|high|xhigh|extra|max|none)$/i)?.[1].toLowerCase();
  return { ...model,
    family: suffix ? model.id.slice(0, -suffix.length - 1) : model.id,
    familyLabel: suffix ? model.label.replace(/\s*\([^()]*\)\s*$/, "") : model.label,
    effortLabel: suffix ? EFFORT_NAMES[suffix] : "Model default",
  };
}
function Select({children, ...rest}: ComponentPropsWithoutRef<"select">) {
  return <div className="relative min-w-0"><select {...rest} className={field}>{children}</select>
    <CaretDown aria-hidden className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
  </div>;
}

export function AntigravityDiagramSettings({ onChange, embedded = false }: { onChange: () => void; embedded?: boolean }) {
  const ai = useSettingsStore(state => state.settings.ai);
  const update = useSettingsStore(state => state.updateSettings);
  const chatEnabled = useAntigravityChatEnabled();
  const diagramEnabled = ai.antigravityAutomaticDiagramsEnabled === true;
  const desktop = hasAntigravityDesktop();
  const chatSupported = supportsAntigravityChat();
  const enabled = chatEnabled || diagramEnabled;
  const [role, setRole] = useState<Role>(() => chatEnabled ? diagramEnabled ? "both" : "chat" : diagramEnabled ? "diagram" : "");
  const [chatOpen, setChatOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [catalog, setCatalog] = useState<AntigravityDiagramModelCatalog>();
  const [model, setModel] = useState(readAntigravityDiagramModel);
  const [roleId, modelId, effortId] = [useId(), useId(), useId()];
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const generation = useRef(0);
  const variants = useMemo(() => catalog?.models.map(variant) ?? [], [catalog]);
  const families = useMemo(() => Array.from(new Map(variants.map(option => [option.family, option.familyLabel])).entries()), [variants]);
  const selected = variants.find(option => option.id === model);
  const defaultVariant = variants.find(option => option.id === catalog?.defaultModel);
  const family = selected?.family ?? "";
  const siblingEfforts = variants.filter(option => option.family === family);
  const wantsDiagrams = role === "diagram" || role === "both";

  useEffect(() => {
    if (!desktop || !enabled || ai.strictLocalOnly || catalog || checking) return;
    let active = true;
    void listAntigravityDiagramModels().then(result => {
      if (active) setCatalog(result);
    }).catch(cause => { if (active) setError(antigravityError(cause)); });
    return () => { active = false; };
  }, [desktop, enabled, ai.strictLocalOnly, catalog, checking]);

  if (!desktop) return null;
  async function checkConnection() {
    if (checking || useSettingsStore.getState().settings.ai.strictLocalOnly) return;
    const id = ++generation.current;
    setChecking(true);
    setError("");
    setMessage("");
    try {
      const result = await listAntigravityDiagramModels();
      if (generation.current !== id || useSettingsStore.getState().settings.ai.strictLocalOnly) return;
      setCatalog(result);
    } catch (e) {
      if (generation.current === id) setError(antigravityError(e));
    } finally { if (generation.current === id) setChecking(false); }
  }

  function save() {
    if (!catalog || ai.strictLocalOnly || !role || (!chatSupported && role !== "diagram") || (wantsDiagrams && (model ? !selected : !defaultVariant))) return;
    setError("");
    try {
      if (wantsDiagrams) saveAntigravityDiagramModel(model);
      setAntigravityChatEnabled(role === "chat" || role === "both");
      if (wantsDiagrams) useLLMProvidersStore.setState({ diagramSubscription: undefined, diagramSubscriptionModel: undefined });
      const state = useSettingsStore.getState().settings.ai;
      update({ ai: { ...state, antigravityAutomaticDiagramsEnabled: wantsDiagrams } });
      setMessage("Antigravity preferences saved.");
      onChange();
    } catch { setError("Couldn’t save these Antigravity preferences on this device."); }
  }

  function disconnect() {
    ++generation.current;
    setCatalog(undefined);
    setRole("");
    setChecking(false);
    setChatOpen(false);
    setError("");
    setMessage("");
    setAntigravityChatEnabled(false);
    const state = useSettingsStore.getState().settings.ai;
    update({ ai: { ...state, antigravityAutomaticDiagramsEnabled: false } });
    onChange();
  }

  const content = <div className="min-w-0 space-y-3">
    <p className="text-sm">Sign in with the <a className="underline" href="https://antigravity.google/docs/install/" target="_blank" rel="noreferrer">official Antigravity CLI</a> first, then check the connection here. Your Gemini plan quota is used; Plethora does not buy extra credits.</p>
    {ai.strictLocalOnly && <p className="text-sm">Unavailable while Local-Only AI is on.</p>}
    {enabled && !ai.strictLocalOnly && <p className="text-sm text-muted-foreground">
      {chatEnabled && diagramEnabled ? "Chat and automatic diagrams enabled." : chatEnabled ? "Antigravity chat enabled." : "Automatic diagrams enabled."}
      {catalog?.weeklyRemaining != null && " Gemini weekly quota remaining: " + catalog.weeklyRemaining + "%."}
    </p>}
    {!catalog && <Button onClick={() => void checkConnection()} disabled={checking || ai.strictLocalOnly}>{checking ? "Checking…" : "Check Antigravity connection"}</Button>}
    {catalog && <div className="max-w-xl space-y-3">
      <div className="space-y-1">
        <label htmlFor={roleId} className="block text-sm font-medium">Use Antigravity for</label>
        <Select id={roleId} value={role} disabled={checking || ai.strictLocalOnly} onChange={event => setRole(event.target.value as Role)}>
          <option value="" disabled>Choose how to use it</option>
          <option value="chat" disabled={!chatSupported}>Antigravity chat</option>
          <option value="diagram">Automatic diagrams</option>
          <option value="both" disabled={!chatSupported}>Chat and diagrams</option>
        </Select>
      </div>
      {!chatSupported && <p className="text-sm text-muted-foreground">Antigravity chat isn’t enabled in this build. Automatic diagrams are still available.</p>}
      {(role === "chat" || role === "both") && <p className="text-sm text-muted-foreground">Choose the chat model and thinking level inside the Antigravity session. This doesn’t change your regular Assistant model.</p>}
      {wantsDiagrams && <>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <label htmlFor={modelId} className="block text-sm font-medium">Diagram model</label>
            <Select id={modelId} value={family} disabled={checking || ai.strictLocalOnly} onChange={event => {
              const id = event.target.value;
              const candidate = variants.find(option => option.family === id && option.effortLabel === selected?.effortLabel) ??
                variants.find(option => option.family === id && option.effortLabel === "Medium") ?? variants.find(option => option.family === id);
              setModel(candidate?.id ?? "");
            }}>
              <option value="" disabled={!defaultVariant}>{defaultVariant ? `CLI default (${defaultVariant.label})` : "Choose a Gemini model"}</option>
              {families.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
          </div>
          <div className="min-w-0 space-y-1">
            <label htmlFor={effortId} className="block text-sm font-medium">Diagram thinking level</label>
            <Select id={effortId} value={selected?.id ?? ""} disabled={!selected || checking || ai.strictLocalOnly} onChange={event => setModel(event.target.value)}>
              {!selected && <option value="">{defaultVariant?.effortLabel ?? "Choose a model first"}</option>}
              {siblingEfforts.map(option => <option key={option.id} value={option.id}>{option.effortLabel}</option>)}
            </Select>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">Automatic diagrams send only the current typed general-knowledge question. Thinking uses Google quota but doesn’t count toward the visible reply limit.</p>
        {model && !selected && <p className="text-sm">Your previous Gemini choice is unavailable. Pick another model before saving.</p>}
      </>}
      <Button disabled={!role || checking || ai.strictLocalOnly || (wantsDiagrams && (model ? !selected : !defaultVariant))} onClick={save}>Save Antigravity preferences</Button>
    </div>}
    <div className="flex flex-wrap gap-2">
      {chatEnabled && chatSupported && <Button variant="outlined" onClick={() => setChatOpen(true)} disabled={ai.strictLocalOnly}>Open Antigravity chat</Button>}
      {enabled && <Button variant="text" onClick={disconnect}>Disconnect from Plethora</Button>}
    </div>
    {message && <p role="status" className="text-sm">{message}</p>}
    {error && <p role="alert" className="text-sm">{error}</p>}
    {chatOpen && chatEnabled && !ai.strictLocalOnly && <AntigravityChatDialog onClose={() => setChatOpen(false)} />}
  </div>;
  return embedded ? content : <SettingsSection title="Google Antigravity" searchId="ai.subscriptions"
    description="Use your existing Antigravity plan for a separate chat session, optional diagrams, or both.">{content}</SettingsSection>;
}
