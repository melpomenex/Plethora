import { useI18n } from "../../lib/i18n";
import { useSettingsStore } from "../../stores/settingsStore";
import { useLLMProvidersStore } from "../../stores/llmProvidersStore";
import { getActiveConversationCloudConfig, isUsableConversationConfig } from "../../lib/ai/providers/cloudProvider";
import { supportsVision } from "../../utils/visionCapability";
import {
  roleId,
  activeDiagramOverrides,
  diagramModelRoles,
  spatialLabels,
  chatGptVisualTarget,
  visualPreferences,
  type SpatialPreferences,
} from "../../lib/visuals/three/preferences";
import { diagramModelIds, FREE_VISION_ROUTE, officialOpenRouter } from "../../lib/visuals/three/openRouterReview";
import { SettingsSearchTarget } from "./search/SettingsSearchNavigation";

const limits = {
  reviewTokens: [640, 32768],
  calls: [1, 12],
  tokens: [256, 4096],
  seconds: [10, 300],
} as const;
export function SpatialSettings({ onChange }: { onChange: () => void }) {
  const { t } = useI18n();
  const { settings, updateSettings } = useSettingsStore();
  const selected = useLLMProvidersStore(getActiveConversationCloudConfig);
  const plan = useLLMProvidersStore((s) => chatGptVisualTarget(s, selected?.model));
  const target = selected && roleId(selected.id, selected.model);
  const providers = useLLMProvidersStore((s) => s.providers);
  const activeOverrides = activeDiagramOverrides(settings.ai.spatial, providers, target);
  const prefs = visualPreferences(activeOverrides, target, target != null && target === plan);
  const models = providers
    .filter(isUsableConversationConfig)
    .flatMap((p) =>
      diagramModelIds(p)
        .map((model) => ({
          id: roleId(p.id, model),
          name: p.name + " · " + model,
          confirmed: (officialOpenRouter(p) && model === FREE_VISION_ROUTE) || p.modelPricing?.[model]?.imageInput === true,
          vision: (officialOpenRouter(p) && model === FREE_VISION_ROUTE) ||
            (p.modelPricing?.[model]?.imageInput ??
            (p.provider === "chatgpt-plan" || supportsVision(p.provider, model))),
          plan: p.provider === "chatgpt-plan",
        }))
    );
  function change(key: keyof SpatialPreferences, value: string | number | boolean) {
    const spatial = { ...settings.ai.spatial, [key]: value };
    if (value === "inherit") delete spatial[key];
    updateSettings({ ai: { ...settings.ai, spatial } });
    onChange();
  }
  function field(key: keyof SpatialPreferences) {
    const isRole = diagramModelRoles.some(role => role === key);
    const value = isRole ? activeOverrides?.[key] ?? "inherit" : prefs[key],
      label = t("assistant." + key, spatialLabels[key]);
    return (
      <label className="flex flex-wrap items-center justify-between gap-2 text-sm">
        {label}
        {typeof value === "boolean" ? (
          <input type="checkbox" checked={value} onChange={(e) => change(key, e.target.checked)} />
        ) : typeof value === "number" ? (
          <input
            className="w-24 rounded border bg-background p-1"
            type="number"
            min={limits[key as keyof typeof limits][0]}
            max={limits[key as keyof typeof limits][1]}
            defaultValue={value}
            onBlur={(e) => {
              const [min, max] = limits[key as keyof typeof limits];
              const n = Math.floor(Math.max(min, Math.min(max, Number(e.target.value) || value)));
              change(key, n);
              e.target.value = String(n);
            }}
          />
        ) : (
          <select
            className="max-w-full rounded border bg-background p-1"
            value={value}
            onChange={(e) => change(key, e.target.value)}
          >
            {key === "reviewMode" ? (
              ["deterministic", "automatic", "strict"].map((v) => (
                <option key={v} value={v}>
                  {t("assistant." + v, v)}
                </option>
              ))
            ) : key === "quality" ? (
              ["Instant · 0", "Fast · 1", "Balanced · 3", "Thorough · 5"].map((v) => (
                <option key={v} value={v.split(" ")[0].toLowerCase()}>
                  {v} repairs
                </option>
              ))
            ) : (
              <>
                <option value="inherit">
                  {selected ? `Use default: ${selected.name} · ${selected.model}${key === "critic" && !models.find(m => m.id === target)?.vision ? " (image review unavailable)" : ""}`
                    : "Use default AI model (none configured)"}
                </option>
                {value && value !== "inherit" && value !== "current" && !models.some(m => m.id === value) &&
                  <option value={value} disabled>Saved model unavailable</option>}
                <option value="">
                  {key === "generator"
                    ? "Assistant answer only"
                    : key === "repair"
                      ? "Use generator"
                      : "Off"}
                </option>
                {key === "critic" && <option value="current">Current model if compatible</option>}
                {models.map((m) => (
                  <option key={m.id} value={m.id} disabled={key === "critic" && !m.vision}>
                    {m.name}
                    {key === "critic"
                      ? m.confirmed
                        ? " · image supported"
                        : m.plan && m.vision
                          ? " · image support unconfirmed"
                          : m.vision
                            ? " · image likely"
                            : " · image unconfirmed"
                      : ""}
                  </option>
                ))}
              </>
            )}
          </select>
        )}
      </label>
    );
  }
  return (
    <SettingsSearchTarget id="ai.spatial" label="Interactive 3D">
      <section className="space-y-3 p-4">
        <h3 className="font-semibold">Interactive 3D</h3>
        <p className="text-sm text-muted-foreground">
          Diagram steps use your default AI model unless overridden below. Image review requires
          a compatible model and follows your review and privacy settings. Cloud calls may use
          your allowance or credits. Image support marked “likely” is inferred from the model name.
        </p>
        <SettingsSearchTarget id="ai.spatial.enabled" label={spatialLabels.enabled}>
          {field("enabled")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.planner" label={spatialLabels.planner}>
          {field("planner")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.compete" label={spatialLabels.compete}>
          {field("compete")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.generator" label={spatialLabels.generator}>
          {field("generator")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.reviewMode" label={spatialLabels.reviewMode}>
          {field("reviewMode")}
        </SettingsSearchTarget>
        <p className="text-sm text-muted-foreground">{t("assistant.reviewHelp")}</p>
        <SettingsSearchTarget id="ai.spatial.hostedReview" label={spatialLabels.hostedReview}>
          {field("hostedReview")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.reviewTokens" label={spatialLabels.reviewTokens}>
          {field("reviewTokens")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.critic" label={spatialLabels.critic}>
          {field("critic")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.repair" label={spatialLabels.repair}>
          {field("repair")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.escalation" label={spatialLabels.escalation}>
          {field("escalation")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.quality" label={spatialLabels.quality}>
          {field("quality")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.calls" label={spatialLabels.calls}>
          {field("calls")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.tokens" label={spatialLabels.tokens}>
          {field("tokens")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.seconds" label={spatialLabels.seconds}>
          {field("seconds")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.localOnly" label={spatialLabels.localOnly}>
          {field("localOnly")}
        </SettingsSearchTarget>
        <SettingsSearchTarget id="ai.spatial.diagnostics" label={spatialLabels.diagnostics}>
          {field("diagnostics")}
        </SettingsSearchTarget>
      </section>
    </SettingsSearchTarget>
  );
}
