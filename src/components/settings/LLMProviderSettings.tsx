/**
 * LLM Provider Settings
 * Configure API keys and model preferences
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "../../lib/i18n";
import { NumericInput } from "../common";
import {
  ArrowsClockwise,
  Check,
  CircleNotch,
  CurrencyDollar,
  Eye,
  EyeSlash,
  Key,
  Pencil,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import { getAvailableModels, type ModelInfo } from "../../api/llm";
import {
  CONTEXT_WINDOW_PRESET_VALUES,
  MIN_PROMPT_HEADROOM,
  formatAutoResolvedLabel,
  isContextComboValid,
  resolveConfiguredContextForProvider,
  type ContextWindowPreset,
} from "../../api/llm/policy";
import { useSettingsStore } from "../../stores/settingsStore";
import {
  isValidHttpBaseUrl,
  normalizeOpenAICompatibleBaseUrl,
  providerRequiresApiKey,
  type ApiKeyLLMProvider,
} from "../../utils/llmProviderUtils";

export interface LLMProviderConfig {
  id: string;
  provider: ApiKeyLLMProvider;
  name: string;
  apiKey: string;
  baseUrl?: string;
  model: string;
  enabled: boolean;
  // Store pricing information for cost calculations
  modelPricing?: Record<string, ModelInfo>;
  temperature: number;
  maxTokens: number;
  systemPrompt?: string;
  contextWindowTokens?: number;
  contextWindowPreset?: ContextWindowPreset;
  modelContextWindows?: Record<string, number>;
}

interface LLMProviderSettingsProps {
  providers: LLMProviderConfig[];
  onAddProvider: (provider: Omit<LLMProviderConfig, "id">) => void;
  onUpdateProvider: (id: string, updates: Partial<LLMProviderConfig>) => void;
  onRemoveProvider: (id: string) => void;
  onTestConnection: (config: LLMProviderConfig) => Promise<boolean>;
  onRefreshModels?: (providerId: string, models: ModelInfo[]) => void;
}

const PROVIDER_TYPES: readonly ApiKeyLLMProvider[] = [
  "openai",
  "anthropic",
  "gemini",
  "deepseek",
  "ollama",
  "openrouter",
  "custom",
];

interface ProviderMeta {
  name: string;
  description: string;
  baseUrl: string;
  placeholderUrl?: string;
  defaultModel: string;
  icon: string;
  models: string[];
}

const PROVIDER_INFO: Record<ApiKeyLLMProvider, ProviderMeta> = {
  openai: {
    name: "OpenAI",
    description: "GPT-4o, GPT-4o-mini, GPT-4-turbo",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o",
    icon: "🤖",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-3.5-turbo"],
  },
  anthropic: {
    name: "Anthropic",
    description: "Claude 3.5 Sonnet, Claude 3.5 Haiku",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-3-5-sonnet-20241022",
    icon: "🧠",
    models: [
      "claude-3-5-sonnet-20241022",
      "claude-3-5-haiku-20241022",
      "claude-3-opus-20240229",
    ],
  },
  gemini: {
    name: "Google Gemini",
    description: "Gemini Flash and Pro models via Google AI",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-3.5-flash",
    icon: "✨",
    models: ["gemini-3.5-flash", "gemini-3.5-pro"],
  },
  deepseek: {
    name: "DeepSeek",
    description: "DeepSeek Chat (V3) and Reasoner (R1), with automatic prompt caching",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    icon: "🐋",
    models: ["deepseek-chat", "deepseek-reasoner"],
  },
  ollama: {
    name: "Ollama",
    description: "Local LLM models (Llama, Mistral, etc.)",
    baseUrl: "http://localhost:11434",
    defaultModel: "llama3.2",
    icon: "💻",
    models: ["llama3.2", "mistral", "codellama", "phi3", "deepseek-coder"],
  },
  openrouter: {
    name: "OpenRouter",
    description: "Unified API for 100+ LLM providers",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "anthropic/claude-3.5-sonnet",
    icon: "🔀",
    models: [
      "anthropic/claude-3.5-sonnet",
      "anthropic/claude-3.5-sonnet:beta",
      "anthropic/claude-3.5-haiku",
      "anthropic/claude-3-opus",
      "openai/gpt-4o",
      "openai/gpt-4o-mini",
      "openai/gpt-4-turbo",
      "google/gemini-pro-1.5",
      "meta-llama/llama-3.1-405b-instruct",
      "deepseek/deepseek-chat",
    ],
  },
  custom: {
    name: "Custom (OpenAI-Compatible)",
    description: "Any OpenAI-compatible API (oMLX, llama.cpp, vLLM, LM Studio, proxies)",
    baseUrl: "",
    placeholderUrl: "http://localhost:8000/v1",
    defaultModel: "",
    icon: "🔌",
    models: [],
  },
};

const AUTO_FETCH_DEBOUNCE_MS = 400;

function getEffectiveBaseUrl(providerType: ApiKeyLLMProvider, baseUrl: string): string {
  const raw = baseUrl.trim() || PROVIDER_INFO[providerType].baseUrl;
  if (!raw) return "";
  if (
    providerType === "custom" ||
    providerType === "openai" ||
    providerType === "gemini" ||
    providerType === "deepseek" ||
    providerType === "openrouter"
  ) {
    return normalizeOpenAICompatibleBaseUrl(raw);
  }
  return raw.replace(/\/+$/, "");
}

function getModelCacheKey(providerType: ApiKeyLLMProvider, baseUrl: string): string {
  return `${providerType}::${getEffectiveBaseUrl(providerType, baseUrl)}`;
}

export function LLMProviderSettings({
  providers,
  onAddProvider,
  onUpdateProvider,
  onRemoveProvider,
  onTestConnection,
}: LLMProviderSettingsProps) {
  const { t } = useI18n();
  const globalContextTokens = useSettingsStore((s) => s.settings.ai.maxTokens);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingProvider, setEditingProvider] = useState<LLMProviderConfig | null>(null);
  const [newProviderType, setNewProviderType] = useState<ApiKeyLLMProvider>("openai");
  const [newProviderName, setNewProviderName] = useState("");
  const [newProviderApiKey, setNewProviderApiKey] = useState("");
  const [newProviderBaseUrl, setNewProviderBaseUrl] = useState("");
  const [newProviderModel, setNewProviderModel] = useState("");
  const [newProviderTemperature, setNewProviderTemperature] = useState(0.7);
  const [newProviderMaxTokens, setNewProviderMaxTokens] = useState(4096);
  const [newProviderContextTokens, setNewProviderContextTokens] = useState(8192);
  const [newProviderContextPreset, setNewProviderContextPreset] = useState<ContextWindowPreset>("8k");
  const [contextValidationError, setContextValidationError] = useState<string | null>(null);
  const [newProviderSystemPrompt, setNewProviderSystemPrompt] = useState("");
  const [testingConnection, setTestingConnection] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, boolean>>({});
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
  const [dynamicModels, setDynamicModels] = useState<Record<string, ModelInfo[]>>({});
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [modelFetchError, setModelFetchError] = useState<string | null>(null);
  const userEditedModelRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const lastAutoFetchKeyRef = useRef<string | null>(null);
  const skipInitialEditAutoFetchRef = useRef(false);

  const isEditing = editingProvider !== null;
  const effectiveBaseUrl = getEffectiveBaseUrl(newProviderType, newProviderBaseUrl);
  const currentModelCacheKey = getModelCacheKey(newProviderType, newProviderBaseUrl);
  const currentDynamicModels = dynamicModels[currentModelCacheKey];
  const newProviderNeedsApiKey = providerRequiresApiKey(
    newProviderType,
    effectiveBaseUrl
  );
  const isCustomProvider = newProviderType === "custom";
  const hasValidEndpoint = isValidHttpBaseUrl(effectiveBaseUrl);

  const startEditing = (provider: LLMProviderConfig) => {
    setEditingProvider(provider);
    setNewProviderType(provider.provider);
    setNewProviderName(provider.name);
    setNewProviderApiKey(provider.apiKey);
    setNewProviderBaseUrl(provider.baseUrl || "");
    setNewProviderModel(provider.model);
    setNewProviderTemperature(provider.temperature ?? 0.7);
    setNewProviderMaxTokens(provider.maxTokens ?? 4096);
    setNewProviderContextTokens(provider.contextWindowTokens ?? 8192);
    setNewProviderContextPreset(provider.contextWindowPreset ?? (provider.contextWindowTokens ? "custom" : "8k"));
    setContextValidationError(null);
    setModelFetchError(null);
    setNewProviderSystemPrompt(provider.systemPrompt ?? "");
    userEditedModelRef.current = Boolean(provider.model?.trim());
    lastAutoFetchKeyRef.current = null;
    setShowAddForm(true);

    // Seed the model dropdown and pricing panel from the saved provider's stored
    // pricing so prices are visible without clicking "Refresh Models" first.
    const storedModels = provider.modelPricing ? Object.values(provider.modelPricing) : [];
    const cacheKey = getModelCacheKey(provider.provider, provider.baseUrl || "");
    if (storedModels.length > 0) {
      skipInitialEditAutoFetchRef.current = true;
      setDynamicModels((prev) => ({ ...prev, [cacheKey]: storedModels }));
    } else {
      skipInitialEditAutoFetchRef.current = false;
    }
  };

  const cancelEditing = () => {
    fetchSeqRef.current += 1;
    lastAutoFetchKeyRef.current = null;
    skipInitialEditAutoFetchRef.current = false;
    userEditedModelRef.current = false;
    setEditingProvider(null);
    setShowAddForm(false);
    setNewProviderName("");
    setNewProviderApiKey("");
    setNewProviderBaseUrl("");
    setNewProviderModel("");
    setNewProviderTemperature(0.7);
    setNewProviderMaxTokens(4096);
    setNewProviderContextTokens(8192);
    setNewProviderContextPreset("8k");
    setContextValidationError(null);
    setModelFetchError(null);
    setNewProviderSystemPrompt("");
  };

  const selectedModelInfo = (currentDynamicModels || []).find((m) => m.id === newProviderModel);
  const resolvedContext = resolveConfiguredContextForProvider(
    {
      provider: newProviderType,
      contextWindowTokens: newProviderContextTokens,
      contextWindowPreset: newProviderContextPreset,
      maxTokens: newProviderMaxTokens,
      model: newProviderModel,
    },
    newProviderModel,
    globalContextTokens,
    selectedModelInfo?.context_length,
  );

  const persistContextFields = () => ({
    contextWindowTokens: resolvedContext,
    contextWindowPreset: newProviderContextPreset,
  });

  const validateOllamaContext = () => {
    if (newProviderType !== "ollama") {
      setContextValidationError(null);
      return true;
    }
    if (!isContextComboValid(resolvedContext, newProviderMaxTokens)) {
      setContextValidationError(
        t("llmProvider.validationContextTooSmall", {
          headroom: String(MIN_PROMPT_HEADROOM),
        }),
      );
      return false;
    }
    setContextValidationError(null);
    return true;
  };

  const canSubmitProvider =
    Boolean(newProviderName.trim()) &&
    (!newProviderNeedsApiKey || Boolean(newProviderApiKey.trim())) &&
    (!isCustomProvider || (hasValidEndpoint && Boolean(newProviderModel.trim())));

  const handleAddProvider = () => {
    if (!canSubmitProvider) {
      return;
    }

    const info = PROVIDER_INFO[newProviderType];
    const modelPricing: Record<string, ModelInfo> = {};
    const models = currentDynamicModels;
    if (models) {
      models.forEach((model) => {
        modelPricing[model.id] = model;
      });
    }

    if (!validateOllamaContext()) return;
    onAddProvider({
      provider: newProviderType,
      name: newProviderName.trim() || info.name,
      apiKey: newProviderApiKey.trim(),
      baseUrl: effectiveBaseUrl || undefined,
      model: newProviderModel.trim() || info.defaultModel,
      enabled: true,
      modelPricing: Object.keys(modelPricing).length > 0 ? modelPricing : undefined,
      temperature: newProviderTemperature,
      maxTokens: newProviderMaxTokens,
      systemPrompt: newProviderSystemPrompt || undefined,
      ...persistContextFields(),
    });
  };

  const handleSaveProvider = () => {
    if (!editingProvider || !canSubmitProvider) return;

    const modelPricing: Record<string, ModelInfo> = {};
    const models = currentDynamicModels;
    if (models) {
      models.forEach((model) => {
        modelPricing[model.id] = model;
      });
    }

    if (!validateOllamaContext()) return;
    onUpdateProvider(editingProvider.id, {
      name: newProviderName.trim(),
      apiKey: newProviderApiKey.trim(),
      baseUrl: effectiveBaseUrl || undefined,
      model: newProviderModel.trim(),
      modelPricing: Object.keys(modelPricing).length > 0 ? modelPricing : undefined,
      temperature: newProviderTemperature,
      maxTokens: newProviderMaxTokens,
      systemPrompt: newProviderSystemPrompt || undefined,
      ...persistContextFields(),
    });
  };

  const handleSubmit = () => {
    if (!canSubmitProvider || !validateOllamaContext()) return;
    if (isEditing) {
      handleSaveProvider();
    } else {
      handleAddProvider();
    }

    // Reset form
    fetchSeqRef.current += 1;
    lastAutoFetchKeyRef.current = null;
    skipInitialEditAutoFetchRef.current = false;
    userEditedModelRef.current = false;
    setNewProviderName("");
    setNewProviderApiKey("");
    setNewProviderBaseUrl("");
    setNewProviderModel("");
    setNewProviderTemperature(0.7);
    setNewProviderMaxTokens(4096);
    setNewProviderContextTokens(8192);
    setNewProviderContextPreset("8k");
    setContextValidationError(null);
    setModelFetchError(null);
    setNewProviderSystemPrompt("");
    setDynamicModels({});
    setShowAddForm(false);
    setEditingProvider(null);
  };

  const handleTestConnection = async (providerId: string) => {
    const provider = providers.find((p) => p.id === providerId);
    if (!provider) return;

    setTestingConnection(providerId);
    try {
      const success = await onTestConnection(provider);
      setTestResults({ ...testResults, [providerId]: success });
    } catch {
      setTestResults({ ...testResults, [providerId]: false });
    } finally {
      setTestingConnection(null);
    }
  };

  const toggleKeyVisibility = (providerId: string) => {
    setVisibleKeys({ ...visibleKeys, [providerId]: !visibleKeys[providerId] });
  };

  const fetchModels = useCallback(async (opts: { isAuto: boolean }) => {
    if (!hasValidEndpoint) {
      if (!opts.isAuto) {
        setModelFetchError("Please enter a valid Base URL first (e.g. http://localhost:8000/v1)");
      }
      return;
    }

    if (newProviderNeedsApiKey && !newProviderApiKey.trim()) {
      if (!opts.isAuto) {
        setModelFetchError(t("llmProvider.enterApiKeyFirst"));
      }
      return;
    }

    const seq = ++fetchSeqRef.current;
    const cacheKey = getModelCacheKey(newProviderType, newProviderBaseUrl);
    const defaultModelForType = PROVIDER_INFO[newProviderType].defaultModel;

    setRefreshingModels(true);
    setModelFetchError(null);
    try {
      const models = await getAvailableModels(
        newProviderType,
        newProviderType === "ollama" ? undefined : (newProviderApiKey.trim() || undefined),
        effectiveBaseUrl
      );
      if (seq !== fetchSeqRef.current) return;
      if (!models || !Array.isArray(models)) {
        throw new Error("Failed to fetch models - invalid response");
      }
      setDynamicModels((prev) => ({ ...prev, [cacheKey]: models }));

      // Automatically pick the first discovered model when:
      // - no model is selected yet (always true for fresh Custom providers)
      // - manual refresh and the current model isn't in the returned list
      // - auto-fetch and the user hasn't typed a custom model ID (or it is still the preset default)
      if (models.length > 0) {
        setNewProviderModel((current) => {
          const trimmed = current.trim();
          const alreadyListed = models.some((m) => m.id === trimmed);
          if (alreadyListed) return current;
          if (!trimmed || !opts.isAuto || !userEditedModelRef.current || trimmed === defaultModelForType) {
            return models[0].id;
          }
          return current;
        });
      }
      setModelFetchError(null);
    } catch (error) {
      if (seq !== fetchSeqRef.current) return;
      console.error("Failed to fetch models:", error);
      const msg = error instanceof Error ? error.message : String(error);
      setModelFetchError(msg);
      setDynamicModels((prev) => {
        const next = { ...prev };
        delete next[cacheKey];
        return next;
      });
    } finally {
      if (seq === fetchSeqRef.current) {
        setRefreshingModels(false);
      }
    }
  }, [
    effectiveBaseUrl,
    hasValidEndpoint,
    newProviderApiKey,
    newProviderBaseUrl,
    newProviderNeedsApiKey,
    newProviderType,
    t,
  ]);

  const handleRefreshModels = () => {
    void fetchModels({ isAuto: false });
  };

  // Automatically discover models whenever the user provides a valid endpoint
  // (and API key when required) inside the Add/Edit Provider form.
  useEffect(() => {
    if (!showAddForm) return;
    if (!hasValidEndpoint) {
      if (!newProviderBaseUrl.trim()) {
        setModelFetchError(null);
      }
      return;
    }
    if (newProviderNeedsApiKey && !newProviderApiKey.trim()) {
      return;
    }

    const fetchKey = `${newProviderType}::${effectiveBaseUrl}::${newProviderApiKey.trim()}`;
    if (skipInitialEditAutoFetchRef.current) {
      skipInitialEditAutoFetchRef.current = false;
      lastAutoFetchKeyRef.current = fetchKey;
      return;
    }
    if (lastAutoFetchKeyRef.current === fetchKey) {
      return;
    }

    const timer = setTimeout(() => {
      lastAutoFetchKeyRef.current = fetchKey;
      void fetchModels({ isAuto: true });
    }, AUTO_FETCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [
    effectiveBaseUrl,
    fetchModels,
    hasValidEndpoint,
    newProviderApiKey,
    newProviderBaseUrl,
    newProviderNeedsApiKey,
    newProviderType,
    showAddForm,
  ]);

  // Format pricing for display
  const formatPrice = (price?: number) => {
    if (price === undefined || price === null) return "N/A";
    if (price === 0) return "Free";
    if (price < 0.001) return `$${formatSubCentPrice(price * 1000)} per 1M tokens`;
    return `$${price.toFixed(4)} per 1K tokens`;
  };

  // Sub-cent per-1K prices are shown per 1M tokens. Render with enough
  // significant digits that a real price never floors to `$0.00` (e.g. `$0.003`,
  // not `$0.00`), dropping trailing zeros.
  const formatSubCentPrice = (per1m: number) => String(parseFloat(per1m.toPrecision(3)));

  const getModelPricing = (modelId: string): ModelInfo | undefined => {
    if (!currentDynamicModels) return undefined;
    return currentDynamicModels.find((m) => m.id === modelId);
  };

  const presetModels: ModelInfo[] = PROVIDER_INFO[newProviderType].models.map((id) => ({
    id,
    name: id,
    context_length: undefined,
    pricing: undefined,
  }));
  const selectableModels: ModelInfo[] = currentDynamicModels ?? presetModels;
  const hasCustomTypedModel =
    Boolean(newProviderModel.trim()) &&
    !selectableModels.some((m) => m.id === newProviderModel);

  return (
    <div className="space-y-6">
      {/* Provider List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-foreground">{t("llmProvider.configuredProviders")}</h3>
          <button
            onClick={() => isEditing ? cancelEditing() : setShowAddForm(!showAddForm)}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm"
          >
            <Plus className="w-4 h-4" />
            Add Provider
          </button>
        </div>

        {providers.length === 0 ? (
          <div className="text-center py-12 bg-muted rounded-lg border-2 border-dashed border-muted-foreground">
            <Key className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-muted-foreground">{t("llmProvider.noApiKeysConfigured")}</p>
            <p className="text-sm text-muted-foreground mt-2">
              Add your OpenAI, Anthropic, Gemini, Ollama, OpenRouter, or custom OpenAI-compatible API endpoints to get started
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {providers.map((provider) => {
              const info = PROVIDER_INFO[provider.provider] ?? PROVIDER_INFO.custom;
              const isVisible = visibleKeys[provider.id];
              const testResult = testResults[provider.id];

              return (
                <div
                  key={provider.id}
                  className={`p-4 bg-card border rounded-lg ${
                    !provider.enabled ? "opacity-50" : ""
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="text-2xl">{info.icon}</div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-foreground">{provider.name}</h4>
                          {!provider.enabled && (
                            <span className="text-xs px-2 py-0.5 bg-muted text-muted-foreground rounded">
                              Disabled
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">{info.description}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Model: <span className="font-mono">{provider.model}</span>
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Temp: {provider.temperature?.toFixed(1)} · {t("llmProvider.maxResponseTokens")}: {provider.maxTokens ?? "default"}
                          {provider.contextWindowTokens
                            ? ` · ${t("llmProvider.contextWindow")}: ${provider.contextWindowTokens}`
                            : ""}
                        </p>
                        {provider.systemPrompt && (
                          <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-xs">
                            System: {provider.systemPrompt}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => startEditing(provider)}
                        className="p-2 hover:bg-muted rounded transition-colors"
                        title="Edit provider"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleTestConnection(provider.id)}
                        disabled={testingConnection === provider.id}
                        className="p-2 hover:bg-muted rounded transition-colors"
                        title="Test connection"
                      >
                        {testingConnection === provider.id ? (
                          <CircleNotch className="w-4 h-4 animate-spin text-muted-foreground" />
                        ) : testResult === true ? (
                          <Check className="w-4 h-4 text-green-500" />
                        ) : testResult === false ? (
                          <div className="w-4 h-4 text-red-500">×</div>
                        ) : (
                          <CircleNotch className="w-4 h-4 text-muted-foreground" />
                        )}
                      </button>

                      <button
                        onClick={() => onUpdateProvider(provider.id, { enabled: !provider.enabled })}
                        className="p-2 hover:bg-muted rounded transition-colors"
                        title={provider.enabled ? "Disable" : "Enable"}
                      >
                        {provider.enabled ? "⏸" : "▶️"}
                      </button>

                      <button
                        onClick={() => onRemoveProvider(provider.id)}
                        className="p-2 hover:bg-destructive hover:text-destructive-foreground rounded transition-colors"
                        title="Remove provider"
                      >
                        <Trash className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* API Key */}
                  <div className="mt-4 flex items-center gap-2">
                    <code className="flex-1 px-3 py-2 bg-muted rounded text-xs font-mono">
                      {provider.apiKey
                        ? (isVisible ? provider.apiKey : "••••••••••••••••••••••••••••••••")
                        : "No API key (keyless endpoint)"}
                    </code>
                    {provider.apiKey && (
                      <button
                        onClick={() => toggleKeyVisibility(provider.id)}
                        className="p-2 hover:bg-muted rounded transition-colors"
                      >
                        {isVisible ? <EyeSlash className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    )}
                  </div>

                  {/* Base URL (if custom) */}
                  {provider.baseUrl && provider.baseUrl !== info.baseUrl && (
                    <div className="mt-2 text-xs text-muted-foreground">
                      Base URL: {provider.baseUrl}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Provider Form */}
      {showAddForm && (
        <div className="p-4 bg-card border rounded-lg space-y-4">
          <h3 className="text-lg font-semibold text-foreground">{isEditing ? "Edit Provider" : t("llmProvider.addNewProvider")}</h3>

          {/* Provider Type Selection */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              Provider Type
            </label>
            <div className="grid grid-cols-2 gap-3">
              {PROVIDER_TYPES.map((type) => {
                const info = PROVIDER_INFO[type];
                return (
                  <button
                    key={type}
                    onClick={() => {
                      if (isEditing) return;
                      fetchSeqRef.current += 1;
                      lastAutoFetchKeyRef.current = null;
                      userEditedModelRef.current = false;
                      setNewProviderType(type);
                      setNewProviderName(type === "custom" ? "Custom" : info.name);
                      setNewProviderBaseUrl(info.baseUrl);
                      setNewProviderModel(info.defaultModel);
                      setNewProviderApiKey("");
                      setModelFetchError(null);
                    }}
                    disabled={isEditing}
                    className={`p-4 border-2 rounded-lg transition-all text-left ${
                      isEditing && newProviderType !== type
                        ? "opacity-50 cursor-not-allowed"
                        : ""
                    } ${
                      newProviderType === type
                        ? "border-primary bg-primary/5"
                        : !isEditing ? "border-border hover:border-muted-foreground" : "border-border"
                    }`}
                  >
                    <div className="text-2xl mb-2">{info.icon}</div>
                    <div className="font-medium text-foreground">{info.name}</div>
                    <div className="text-xs text-muted-foreground mt-1">{info.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Name */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              Name
            </label>
            <input
              type="text"
              value={newProviderName}
              onChange={(e) => setNewProviderName(e.target.value)}
              placeholder={isCustomProvider ? "e.g. oMLX, vLLM, LM Studio" : "Custom name for this provider"}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-foreground"
            />
          </div>

          {/* API Key */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              {newProviderNeedsApiKey ? "API Key" : "API Key (Optional)"}
            </label>
            <div className="flex gap-2">
              <input
                type={visibleKeys[newProviderType] ? "text" : "password"}
                value={newProviderApiKey}
                onChange={(e) => setNewProviderApiKey(e.target.value)}
                placeholder={newProviderNeedsApiKey ? "sk-..." : "Optional for local or keyless endpoint"}
                className="flex-1 px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-foreground font-mono text-sm"
              />
            </div>
            {!newProviderNeedsApiKey && (
              <p className="text-xs text-muted-foreground mt-1">
                {isCustomProvider
                  ? "Optional — leave empty for local OpenAI-compatible servers such as oMLX, llama.cpp, vLLM, or LM Studio."
                  : "API key is optional for local Ollama or local OpenAI-compatible endpoints such as `llama.cpp`."}
              </p>
            )}
          </div>

          {/* Base URL */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              {isCustomProvider ? "Base URL" : "Base URL (Optional)"}
            </label>
            <input
              type="url"
              value={newProviderBaseUrl}
              onChange={(e) => setNewProviderBaseUrl(e.target.value)}
              placeholder={PROVIDER_INFO[newProviderType].placeholderUrl ?? PROVIDER_INFO[newProviderType].baseUrl}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-foreground text-sm"
            />
            <p className="text-xs text-muted-foreground mt-1">
              {isCustomProvider
                ? "Enter an OpenAI-compatible endpoint (e.g. http://localhost:8000/v1 or http://localhost:8000). Models will be fetched automatically."
                : `Default: ${PROVIDER_INFO[newProviderType].baseUrl}`}
            </p>
          </div>

          {/* Model Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-foreground">
                Model
              </label>
              <button
                type="button"
                onClick={handleRefreshModels}
                disabled={refreshingModels || !hasValidEndpoint || (newProviderNeedsApiKey && !newProviderApiKey.trim())}
                className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 disabled:opacity-50 disabled:cursor-not-allowed"
                title={`Fetch latest models from ${PROVIDER_INFO[newProviderType].name}`}
              >
                <ArrowsClockwise className={`w-3 h-3 ${refreshingModels ? "animate-spin" : ""}`} />
                {refreshingModels ? "Fetching Models..." : "Refresh Models"}
              </button>
            </div>
            {selectableModels.length > 0 && (
              <select
                value={newProviderModel}
                onChange={(e) => {
                  userEditedModelRef.current = true;
                  setNewProviderModel(e.target.value);
                }}
                disabled={refreshingModels}
                className="w-full px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-foreground disabled:opacity-50"
              >
                {hasCustomTypedModel && (
                  <option value={newProviderModel}>{newProviderModel}</option>
                )}
                {selectableModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name} {model.pricing?.prompt !== undefined &&
                      `(in: ${formatPrice(model.pricing.prompt)}, out: ${formatPrice(model.pricing.completion)})`
                    }
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              value={newProviderModel}
              onChange={(e) => {
                userEditedModelRef.current = true;
                setNewProviderModel(e.target.value);
              }}
              placeholder={
                isCustomProvider
                  ? (refreshingModels
                    ? "Fetching models from endpoint..."
                    : "Auto-filled after entering Base URL, or enter a model ID manually")
                  : "Enter a custom model ID"
              }
              className={`w-full ${selectableModels.length > 0 ? "mt-2" : ""} px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-foreground font-mono text-sm`}
            />
            
            {/* Pricing Display for Selected Model */}
            {(() => {
              const selectedModel = getModelPricing(newProviderModel);
              if (!selectedModel?.pricing) return null;
              return (
                <div className="mt-2 p-2 bg-muted/50 rounded-lg text-xs">
                  <div className="flex items-center gap-1 text-muted-foreground mb-1">
                    <CurrencyDollar className="w-3 h-3" />
                    <span className="font-medium">{t("llmProvider.pricingPer1k")}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {selectedModel.pricing.prompt !== undefined && (
                      <div>
                        <span className="text-muted-foreground">{t("llmProvider.input")}</span>{" "}
                        <span className="font-medium">{formatPrice(selectedModel.pricing.prompt)}</span>
                      </div>
                    )}
                    {selectedModel.pricing.completion !== undefined && (
                      <div>
                        <span className="text-muted-foreground">{t("llmProvider.output")}</span>{" "}
                        <span className="font-medium">{formatPrice(selectedModel.pricing.completion)}</span>
                      </div>
                    )}
                    {selectedModel.pricing.cache_read !== undefined && (
                      <div>
                        <span className="text-muted-foreground">{t("llmProvider.cacheRead")}</span>{" "}
                        <span className="font-medium">{formatPrice(selectedModel.pricing.cache_read)}</span>
                      </div>
                    )}
                    {selectedModel.pricing.cache_write !== undefined && (
                      <div>
                        <span className="text-muted-foreground">{t("llmProvider.cacheWrite")}</span>{" "}
                        <span className="font-medium">{formatPrice(selectedModel.pricing.cache_write)}</span>
                      </div>
                    )}
                  </div>
                  {selectedModel.context_length && (
                    <div className="mt-1 text-muted-foreground">
                      Context window: {(selectedModel.context_length / 1000).toFixed(0)}k tokens
                    </div>
                  )}
                </div>
              );
            })()}
            
            {currentDynamicModels && (
              <p className="text-xs text-muted-foreground mt-1">
                {currentDynamicModels.length} models available from {PROVIDER_INFO[newProviderType].name}
              </p>
            )}

            {modelFetchError && (
              <p className="text-xs text-destructive mt-1" role="alert">
                {modelFetchError}
              </p>
            )}
          </div>

          {/* Temperature */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              Temperature: {newProviderTemperature.toFixed(1)}
            </label>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={newProviderTemperature}
              onChange={(e) => setNewProviderTemperature(parseFloat(e.target.value))}
              className="w-full"
            />
            <div className="flex justify-between text-xs text-muted-foreground mt-1">
              <span>Precise (0.0)</span>
              <span>Creative (2.0)</span>
            </div>
          </div>

          {/* Max response tokens */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              {t("llmProvider.maxResponseTokens")}
            </label>
            <NumericInput
              min={1}
              max={128000}
              value={newProviderMaxTokens}
              onChange={(value) => setNewProviderMaxTokens(value)}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-foreground"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              {t("llmProvider.contextWindow")}
            </label>
            <div className="flex flex-wrap gap-2 mb-2">
              {(["auto", "4k", "8k", "16k", "32k", "64k", "128k", "custom"] as ContextWindowPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setNewProviderContextPreset(preset);
                    if (preset !== "auto" && preset !== "custom") {
                      setNewProviderContextTokens(CONTEXT_WINDOW_PRESET_VALUES[preset]);
                    }
                  }}
                  className={`px-2 py-1 text-xs rounded-lg border ${
                    newProviderContextPreset === preset
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background border-border text-foreground"
                  }`}
                >
                  {preset === "auto" ? t("llmProvider.presetAuto") : preset.toUpperCase()}
                </button>
              ))}
            </div>
            {newProviderContextPreset !== "auto" && (
              <NumericInput
                min={1024}
                max={1000000}
                step={1024}
                value={newProviderContextTokens}
                onChange={(value) => {
                  setNewProviderContextPreset("custom");
                  setNewProviderContextTokens(value);
                }}
                className="w-full px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-foreground"
              />
            )}
            {newProviderContextPreset === "auto" && (
              <p className="text-xs text-muted-foreground mt-1">
                {formatAutoResolvedLabel(resolvedContext)}
              </p>
            )}
            {selectedModelInfo?.context_length ? (
              <p className="text-xs text-muted-foreground mt-1">
                {t("llmProvider.modelMaximum", { n: String(selectedModelInfo.context_length) })}
              </p>
            ) : null}
            {newProviderType === "ollama" && resolvedContext > 8192 && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                {t("llmProvider.contextWarning")}
              </p>
            )}
            {contextValidationError && (
              <p className="text-xs text-destructive mt-1">{contextValidationError}</p>
            )}
            <p className="text-xs text-muted-foreground mt-1">{t("llmProvider.contextWindowHelp")}</p>
          </div>

          {/* System Prompt */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              System Prompt (optional)
            </label>
            <textarea
              value={newProviderSystemPrompt}
              onChange={(e) => setNewProviderSystemPrompt(e.target.value)}
              placeholder="You are a helpful assistant..."
              rows={3}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-foreground text-sm"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              onClick={cancelEditing}
              className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/90 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={!canSubmitProvider}
              data-testid="provider-form-submit"
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isEditing ? "Save Changes" : "Add Provider"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
