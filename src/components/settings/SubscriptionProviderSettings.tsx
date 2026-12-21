import { useEffect, useId, useState, type ComponentPropsWithoutRef } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { Button } from "../md3/Button";
import { SettingsSection } from "./SettingsPage";
import { AntigravityDiagramSettings } from "./AntigravityDiagramSettings";
import { useLLMProvidersStore } from "../../stores/llmProvidersStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { hasAntigravityDesktop } from "../../lib/ai/antigravityDiagrams";
import { roleId as spatialRoleId, wasChatGptPreset } from "../../lib/visuals/three/preferences";
import {
  disconnectSubscription, subscriptionFailure, subscriptionModels, subscriptionSignIn, subscriptionStatus,
  SUBSCRIPTION_NAMES, supportsSubscriptionConnection, type SubscriptionModel, type SubscriptionStatus,
} from "../../lib/ai/subscriptionProviders";
import type { SubscriptionProvider } from "../../utils/llmProviderUtils";

type Choice = SubscriptionProvider | "antigravity";
const PLANS = ["chatgpt-plan", "copilot-plan", "minimax-plan"] as const;
const inputClass = "min-h-11 w-full min-w-0 rounded-md border border-border bg-background px-3 text-sm text-foreground";

function PlanSelect({ children, ...props }: ComponentPropsWithoutRef<"select">) {
  return <div className="relative min-w-0">
    <select {...props} className={inputClass + " appearance-none pe-9"}>{children}</select>
    <CaretDown aria-hidden className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
  </div>;
}

export function SubscriptionProviderSettings({ onChange }: { onChange: () => void }) {
  const pickerId = useId();
  const modelId = useId();
  const roleId = useId();
  const keyId = useId();
  const [planKey, setPlanKey] = useState("");
  const [available, setAvailable] = useState<Partial<Record<SubscriptionProvider, SubscriptionStatus>>>({});
  const [choice, setChoice] = useState<Choice | "">(() => {
    const state = useLLMProvidersStore.getState();
    return state.defaultSubscription ?? state.diagramSubscription ?? "";
  });
  const [role, setRole] = useState<"chat" | "diagram" | "both">(() => {
    const state = useLLMProvidersStore.getState();
    const initial = state.defaultSubscription ?? state.diagramSubscription ?? "";
    return initial && state.defaultSubscription === initial && state.diagramSubscription !== initial ? "chat" : "both";
  });
  const [catalog, setCatalog] = useState<{ provider: SubscriptionProvider; models: SubscriptionModel[]; loading?: boolean; error?: string }>();
  const [catalogRefresh, setCatalogRefresh] = useState(0);
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const strict = useSettingsStore(s => s.settings.ai.strictLocalOnly);
  const googleDiagrams = useSettingsStore(s => s.settings.ai.antigravityAutomaticDiagramsEnabled);
  const defaultSubscription = useLLMProvidersStore(s => s.defaultSubscription);
  const diagramSubscription = useLLMProvidersStore(s => s.diagramSubscription);
  const rows = useLLMProvidersStore(s => s.providers);
  const connectedRow = rows.find(row => row.provider === choice && row.enabled);
  const canUseDesktop = supportsSubscriptionConnection();
  const googleAvailable = canUseDesktop && hasAntigravityDesktop();
  const selectedPlan = choice && choice !== "antigravity" ? choice : undefined;
  const status = selectedPlan ? available[selectedPlan] : undefined;
  const ready = Boolean(status?.available && status.connected && !status.needsReconnect && !status.keychainRequired &&
    (selectedPlan !== "chatgpt-plan" || status.planUsageEnabled));
  const selectedCatalog = catalog && catalog.provider === selectedPlan ? catalog : undefined;
  const models = ready && !strict ? selectedCatalog?.models ?? [] : [];

  useEffect(() => {
    if (!canUseDesktop || strict) return;
    let active = true;
    for (const id of PLANS) {
      void subscriptionStatus(id)
        .catch(() => ({ available: false, connected: false }))
        .then(value => { if (active) setAvailable(current => ({ ...current, [id]: value })); });
    }
    return () => { active = false; };
  }, [canUseDesktop, strict]);

  useEffect(() => {
    if (!selectedPlan || strict || !ready || busy) return;
    let active = true;
    setCatalog({ provider: selectedPlan, models: [], loading: true });
    setModel("");
    void subscriptionModels(selectedPlan).then(entries => {
      if (!active) return;
      const list = Array.from(new Map(entries.filter(option => option.id?.trim() && option.name?.trim())
        .map(option => [option.id, option])).values());
      const state = useLLMProvidersStore.getState();
      const saved = state.providers.find(row => row.provider === selectedPlan && row.enabled)?.model ??
        (state.diagramSubscription === selectedPlan ? state.diagramSubscriptionModel : undefined);
      setModel(list.some(option => option.id === saved) ? saved! : list.length === 1 ? list[0].id : "");
      setCatalog({ provider: selectedPlan, models: list,
        error: list.length ? undefined : "This account didn’t offer any models for Plethora." });
    }).catch(error => {
      if (!active) return;
      setCatalog({ provider: selectedPlan, models: [], error: subscriptionFailure(selectedPlan, error).message });
    });
    return () => { active = false; };
  }, [selectedPlan, ready, busy, strict, catalogRefresh]);

  async function connect(provider: SubscriptionProvider) {
    if (busy || strict) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const prior = provider === "copilot-plan" && !available[provider]?.available
        ? await subscriptionStatus(provider) : available[provider];
      if (provider === "copilot-plan" && !prior?.available) {
        setError("The Copilot CLI wasn’t found. Install it using the link above and try again.");
        return;
      }
      const needsConnection = !prior?.connected || prior.needsReconnect || (provider === "chatgpt-plan" && !prior.planUsageEnabled);
      const status = needsConnection ? await subscriptionSignIn(provider, planKey.trim()) : await subscriptionStatus(provider);
      setPlanKey("");
      setAvailable(value => ({ ...value, [provider]: status }));
      if (!status.connected || (provider === "chatgpt-plan" && !status.planUsageEnabled)) {
        setError(provider === "chatgpt-plan" ? "Allow plan usage on the ChatGPT sign-in page, then reconnect."
          : provider === "copilot-plan" ? "Sign in with an eligible GitHub Copilot account and try again."
            : "MiniMax couldn’t verify Token Plan access for that key.");
        return;
      }
      setMessage("Connected. Choose a model and how you want to use it.");
    } catch (error) {
      setError(subscriptionFailure(provider, error).message);
    } finally { setBusy(false); }
  }

  function assign(provider: SubscriptionProvider, role: "chat" | "diagram" | "both") {
    if (busy || strict || !model || !models.some(option => option.id === model)) return;
    const state = useLLMProvidersStore.getState();
    const previous = state.providers.find(row => row.provider === provider);
    const config = { id: previous?.id ?? provider, provider, name: SUBSCRIPTION_NAMES[provider], apiKey: "", model, enabled: true, temperature: 0.7, maxTokens: 4096,
      ...(provider === "chatgpt-plan" ? {
        modelPricing: { [model]: models.find(option => option.id === model)! },
        diagramReviewModel: role === "both" ? model : undefined,
      } : {}),
    };
    useLLMProvidersStore.setState({
      ...(role !== "diagram" ? {
        providers: previous ? state.providers.map(row => row.id === previous.id ? config : row) : [...state.providers, config],
        defaultProviderId: config.id,
        defaultSubscription: provider,
      } : {}),
      ...(role !== "chat" ? { diagramSubscription: provider, diagramSubscriptionModel: model }
        : state.diagramSubscription === provider ? { diagramSubscription: undefined, diagramSubscriptionModel: undefined } : {}),
    });
    if (role !== "chat") {
      const settings = useSettingsStore.getState();
      const nextAi = { ...settings.settings.ai, antigravityAutomaticDiagramsEnabled: false };
      if (provider === "chatgpt-plan" && role === "both" && previous &&
          wasChatGptPreset(nextAi.spatial, spatialRoleId(previous.id, previous.model))) {
        delete nextAi.spatial;
      }
      settings.updateSettings({ ai: nextAi });
    }
    setMessage(role === "both" ? "Chat and diagrams updated." : role === "chat" ? "Default chat model updated." : "Automatic diagrams updated.");
    onChange();
  }

  async function disconnect(provider: SubscriptionProvider) {
    setBusy(true);
    setError("");
    setMessage("");
    const state = useLLMProvidersStore.getState();
    useLLMProvidersStore.setState({
      providers: state.providers.filter(row => row.provider !== provider),
      defaultProviderId: state.providers.some(row => row.id === state.defaultProviderId && row.provider === provider) ? undefined : state.defaultProviderId,
      defaultSubscription: state.defaultSubscription === provider ? undefined : state.defaultSubscription,
      diagramSubscription: state.diagramSubscription === provider ? undefined : state.diagramSubscription,
      diagramSubscriptionModel: state.diagramSubscription === provider ? undefined : state.diagramSubscriptionModel,
    });
    setCatalog(undefined);
    setModel("");
    onChange();
    try {
      const result = await disconnectSubscription(provider);
      setAvailable(value => ({ ...value, [provider]: { available: true, connected: false } }));
      setMessage(result.remoteRevoked ? "Disconnected." : "Removed from Plethora. You can revoke the original permission or key with your provider.");
    } catch {
      setError("No longer selected in Plethora. Sign out or revoke access with the provider to finish removing the connection.");
    } finally { setBusy(false); }
  }

  if (!canUseDesktop) return null;
  return (
    <SettingsSection title="AI subscriptions" searchId="ai.subscriptions"
      description="Use a plan you already have for chat or automatic diagrams. API keys and local models are separate.">
      <div className="min-w-0 space-y-3">
        <div className="max-w-md space-y-1">
          <label htmlFor={pickerId} className="block text-sm font-medium">Provider</label>
          <PlanSelect id={pickerId} value={choice} disabled={busy}
            onChange={event => {
              const next = event.target.value as Choice | "";
              setChoice(next);
              setRole(next === "chatgpt-plan" ? "both" : "chat");
              setPlanKey(""); setCatalog(undefined); setModel(""); setMessage(""); setError("");
            }}>
            <option value="">Choose a provider</option>
            {PLANS.filter(id => available[id]?.previewEnabled || available[id]?.available || rows.some(row => row.provider === id)).map(id =>
              <option key={id} value={id}>{SUBSCRIPTION_NAMES[id]}</option>)}
            {googleAvailable && <option value="antigravity">Google Antigravity</option>}
          </PlanSelect>
        </div>
        {(defaultSubscription || diagramSubscription || googleDiagrams) && <p className="break-words text-sm text-muted-foreground">
          {defaultSubscription && <>Default chat: {SUBSCRIPTION_NAMES[defaultSubscription]}. </>}
          {diagramSubscription ? <>Automatic diagrams: {SUBSCRIPTION_NAMES[diagramSubscription]}.</> : googleDiagrams ? "Automatic diagrams: Google Antigravity." : null}
        </p>}
        {strict && <p className="text-sm">Subscriptions are unavailable while Strict Local-Only AI is on.</p>}
        {choice === "antigravity" && <AntigravityDiagramSettings embedded onChange={onChange} />}
        {selectedPlan && <>
          {selectedPlan === "chatgpt-plan" ? <p className="text-sm text-muted-foreground">
            Uses eligible ChatGPT plan allowance or available ChatGPT credits. Your ChatGPT conversations aren’t shared.
          </p> : selectedPlan === "copilot-plan" ? <p className="text-sm text-muted-foreground">
            Requires the <a className="underline" href="https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli" target="_blank" rel="noreferrer">official GitHub Copilot CLI</a>. Uses Copilot plan credits; overage depends on your GitHub billing settings.
          </p> : <p className="text-sm text-muted-foreground">
            Use a <a className="underline" href="https://platform.minimax.io/subscribe/token-plan" target="_blank" rel="noreferrer">MiniMax Token Plan</a> key for included usage. Pay-as-you-go keys are not accepted.
          </p>}
          {selectedPlan === "minimax-plan" && !status?.connected && <div className="max-w-md space-y-1">
            <label htmlFor={keyId} className="block text-sm font-medium">Token Plan key</label>
            <input id={keyId} type="password" value={planKey} onChange={event => setPlanKey(event.target.value)}
              autoComplete="off" spellCheck={false} className={inputClass} disabled={busy || strict} />
          </div>}
          {status?.keychainRequired && <p className="text-sm">
            {selectedPlan === "chatgpt-plan" ? "Unlock your OS keychain, then try connecting again." : "Enable Plethora’s OS keychain support to connect this plan."}
          </p>}
          {status?.accountLabel && <p className="break-words text-sm">{status.accountLabel}</p>}
          {!ready && <Button onClick={() => void connect(selectedPlan)} disabled={busy || strict || (!status?.available && selectedPlan !== "copilot-plan") ||
            (selectedPlan === "minimax-plan" && (status?.keychainRequired || (!status?.connected && !planKey.trim())))}>
            {busy ? "Connecting…" : selectedPlan === "chatgpt-plan" ? (status?.connected ? "Reconnect ChatGPT" : "Continue with ChatGPT")
              : selectedPlan === "copilot-plan" ? "Continue with GitHub" : "Connect plan"}
          </Button>}
          <div className="max-w-xl space-y-2" aria-busy={ready && !selectedCatalog?.error && (selectedCatalog?.loading ?? !selectedCatalog)}>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <label htmlFor={modelId} className="block text-sm font-medium">Model</label>
                <PlanSelect id={modelId} value={models.length ? model : ""} disabled={busy || !models.length} onChange={e => setModel(e.target.value)}>
                  <option value="" disabled>{strict ? "Unavailable in Local-Only mode" : !ready ? "Connect to see models" :
                    selectedCatalog?.error ? "No models loaded" : selectedCatalog?.loading || !selectedCatalog ? "Loading models…" : "Choose a model"}</option>
                  {models.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
                </PlanSelect>
              </div>
              {models.length > 0 && <div className="min-w-0 space-y-1">
                <label htmlFor={roleId} className="block text-sm font-medium">Use for</label>
                <PlanSelect id={roleId} value={role} disabled={busy} onChange={event => setRole(event.target.value as typeof role)}>
                  <option value="chat">Default chat</option>
                  <option value="diagram">Automatic diagrams</option>
                  <option value="both">Chat and diagrams</option>
                </PlanSelect>
              </div>}
            </div>
            {ready && !strict && selectedCatalog?.error && <>
              <p role="alert" className="text-sm">{selectedCatalog.error}</p>
              <Button variant="text" onClick={() => setCatalogRefresh(value => value + 1)}>Reload models</Button>
            </>}
            {models.length > 0 && <>
              <p className="text-sm text-muted-foreground">{selectedPlan === "chatgpt-plan" && role === "both"
                ? "Saving uses this ChatGPT model for chat, diagrams, review and corrections. For standalone questions, ChatGPT may receive the question, explanation, diagram image and measurements. Extra calls use your plan allowance or credits. Your Interactive 3D overrides still apply."
                : "The model list comes from this provider. Optional diagrams send only the current typed question."}</p>
              <Button onClick={() => assign(selectedPlan, role)} disabled={strict || busy || !model}>Save model</Button>
            </>}
          </div>
          {(connectedRow || status?.connected || diagramSubscription === selectedPlan) && <details className="max-w-md text-sm">
            <summary className="w-fit cursor-pointer py-2">Manage connection</summary>
            {selectedPlan === "chatgpt-plan" && <p className="py-1"><a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer" className="underline">Manage ChatGPT usage</a></p>}
          {defaultSubscription === selectedPlan && <Button variant="text" disabled={busy} onClick={() => {
            useLLMProvidersStore.setState({ defaultSubscription: undefined, defaultProviderId: undefined });
            onChange();
          }}>Stop using as default chat</Button>}
          {diagramSubscription === selectedPlan && <Button variant="text" disabled={busy} onClick={() => {
            useLLMProvidersStore.setState({ diagramSubscription: undefined, diagramSubscriptionModel: undefined });
            onChange();
          }}>Turn off automatic diagrams</Button>}
            <Button variant="text" disabled={busy} onClick={() => void disconnect(selectedPlan)}>Disconnect from Plethora</Button>
          </details>}
        </>}
        {message && <p role="status" className="text-sm">{message}</p>}
        {error && <p role="alert" className="text-sm">{error}</p>}
      </div>
    </SettingsSection>
  );
}
