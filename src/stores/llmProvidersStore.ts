import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { generateId } from '../utils/id';
import type { ModelInfo } from '../api/llm';
import type { ContextWindowPreset } from '../api/llm/policy';
import { isSubscriptionProvider, providerAllowsKeylessAccess, type ConfiguredLLMProvider, type SubscriptionProvider } from '../utils/llmProviderUtils';
import { invokeCommand, isTauri } from '../lib/tauri';

export interface LLMProviderConfig {
  id: string;
  provider: ConfiguredLLMProvider;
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
  /** Configured runtime context for local models (Ollama `num_ctx`). */
  contextWindowTokens?: number;
  contextWindowPreset?: ContextWindowPreset;
  /** Optional per-model context overrides keyed by model id. */
  modelContextWindows?: Record<string, number>;
}

interface LLMProvidersState {
  providers: LLMProviderConfig[];
  defaultSubscription?: SubscriptionProvider;
  diagramSubscription?: SubscriptionProvider;
  diagramSubscriptionModel?: string;
  addProvider: (provider: Omit<LLMProviderConfig, 'id'>) => Promise<boolean>;
  updateProvider: (id: string, updates: Partial<LLMProviderConfig>) => Promise<boolean>;
  removeProvider: (id: string) => void;
  getProvider: (id: string) => LLMProviderConfig | undefined;
  getEnabledProviders: () => LLMProviderConfig[];
  getProvidersByType: (type: ConfiguredLLMProvider) => LLMProviderConfig[];
}

export async function syncPrimaryProviderToNativeAI(
  providers: LLMProviderConfig[],
): Promise<boolean> {
  // Resolves `true` when there is nothing to sync (web/desktop-less runtime,
  // no enabled provider, or a Gemini provider that stays on the chat path) or
  // when every native write succeeded. Resolves `false` if any native write
  // (`set_api_key` / `set_ai_config`) rejected, so the save UI can surface an
  // accurate error toast instead of claiming success.
  if (typeof window === 'undefined' || !isTauri()) return true;

  const provider = providers.find((candidate) => candidate.enabled && !isSubscriptionProvider(candidate.provider));
  // Gemini's API is not OpenAI-compatible with the native AI provider enum
  // used by flashcard generation, Q&A, and summarization, so it stays on the
  // assistant chat path (commands/llm.rs). DeepSeek is OpenAI-compatible and
  // syncs into the native enum through its own provider variant and base URL.
  if (!provider || provider.provider === 'gemini' || isSubscriptionProvider(provider.provider)) return true;

  let succeeded = true;
  try {
    if (provider.provider !== 'ollama' && provider.apiKey.trim()) {
      try {
        await invokeCommand('set_api_key', {
          provider: provider.provider,
          apiKey: provider.apiKey,
        });
      } catch (error) {
        // The provider registry already owns this configured secret. A keychain
        // migration failure must not prevent the browser extension from using
        // the same live provider as the desktop UI — but it IS a persistence
        // failure the user should hear about.
        console.warn('[AI] Could not migrate provider key to the keychain:', error);
        succeeded = false;
      }
    }

    const models = {
      openai_model: 'gpt-4o-mini',
      anthropic_model: 'claude-3-5-sonnet-20241022',
      openrouter_model: 'anthropic/claude-3.5-sonnet',
      ollama_model: 'llama3.2',
      deepseek_model: 'deepseek-chat',
    };
    const modelKey = `${provider.provider}_model` as keyof typeof models;
    models[modelKey] = provider.model;

    const apiKeys: Record<string, string> = {};
    if (provider.provider !== 'ollama' && provider.apiKey.trim()) {
      apiKeys[provider.provider] = provider.apiKey;
    }

    try {
      await invokeCommand('set_ai_config', {
        config: {
          default_provider: {
            openai: 'OpenAI',
            anthropic: 'Anthropic',
            openrouter: 'OpenRouter',
            ollama: 'Ollama',
            deepseek: 'DeepSeek',
          }[provider.provider],
          api_keys: apiKeys,
          models,
          local_settings: {
            ollama_base_url: provider.provider === 'ollama'
              ? (provider.baseUrl || 'http://localhost:11434').replace(/\/v1\/?$/, '')
              : 'http://localhost:11434',
            // OpenAI-compatible custom endpoints (e.g. Inception Mercury) must
            // reach the native Q&A/summarize/flashcard commands too, not just chat.
            openai_base_url: provider.provider === 'openai' && provider.baseUrl?.trim()
              ? provider.baseUrl.trim()
              : 'https://api.openai.com/v1',
            deepseek_base_url: provider.provider === 'deepseek' && provider.baseUrl?.trim()
              ? provider.baseUrl.trim()
              : 'https://api.deepseek.com/v1',
            ollama_context_tokens: provider.provider === 'ollama'
              ? (provider.contextWindowTokens ?? 4096)
              : undefined,
            ollama_model_context_windows: provider.provider === 'ollama'
              ? provider.modelContextWindows
              : undefined,
          },
        },
      });
    } catch (error) {
      console.warn('[AI] Failed to synchronize the provider registry with native AI:', error);
      succeeded = false;
    }
  } catch (error) {
    console.warn('[AI] Failed to synchronize the provider registry with native AI:', error);
    succeeded = false;
  }
  return succeeded;
}

type SavedProviders = Pick<LLMProvidersState, "providers" | "defaultSubscription" | "diagramSubscription" | "diagramSubscriptionModel">;

export const useLLMProvidersStore = create<LLMProvidersState>()(
  persist<LLMProvidersState, [], [], SavedProviders>(
    (set, get) => ({
      providers: [],

      addProvider: (provider) => {
        const newProvider: LLMProviderConfig = {
          ...provider,
          id: generateId(),
          temperature: provider.temperature ?? 0.7,
          maxTokens: provider.maxTokens ?? 4096,
        };
        set((state) => ({
          providers: [...state.providers, newProvider],
        }));
        return syncPrimaryProviderToNativeAI(get().providers);
      },

      updateProvider: (id, updates) => {
        set((state) => ({
          providers: state.providers.map((p) =>
            p.id === id ? { ...p, ...updates } : p
          ),
        }));
        return syncPrimaryProviderToNativeAI(get().providers);
      },

      removeProvider: (id) => {
        set((state) => ({
          providers: state.providers.filter((p) => p.id !== id),
        }));
        void syncPrimaryProviderToNativeAI(get().providers);
      },

      getProvider: (id) => {
        return get().providers.find((p) => p.id === id);
      },

      getEnabledProviders: () => {
        const enabled = get().providers.filter((p) => p.enabled);
        return enabled;
      },

      getProvidersByType: (type) => {
        return get().providers.filter((p) => p.provider === type);
      },
    }),
    {
      name: 'llm-providers-storage',
      version: 1,
      migrate: (persisted: unknown, version: number) => {
        const state = persisted as SavedProviders;
        if (!state?.providers) return state;
        if (version < 1) {
          state.providers = state.providers.map((provider) => {
            if (provider.provider !== 'ollama' || provider.contextWindowTokens != null) {
              return provider;
            }
            const globalFallback = 8192;
            return {
              ...provider,
              contextWindowTokens: Math.max(globalFallback, 8192),
            };
          });
        }
        return state;
      },
      // Persist API keys in localStorage for now
      // TODO: Implement proper encryption or use system keychain
      partialize: (state) => ({
        providers: state.providers,
        defaultSubscription: state.defaultSubscription,
        diagramSubscription: state.diagramSubscription,
        diagramSubscriptionModel: state.diagramSubscriptionModel,
      }),
      // Clean up providers with empty API keys on hydration using merge
      // This prevents infinite loops caused by mutating state in onRehydrateStorage
      merge: (persistedState, currentState) => {
        const persisted = persistedState as SavedProviders | undefined;
        if (!persisted || !persisted.providers) {
          return currentState;
        }
        // Remove providers with empty API keys only when the configured endpoint really requires one.
        const cleanedProviders = persisted.providers.flatMap((p) => {
          if (isSubscriptionProvider(p.provider)) {
            return isTauri() && p.model ? [{ ...p, apiKey: "", baseUrl: undefined }] : [];
          }
          return providerAllowsKeylessAccess(p.provider, p.baseUrl) || p.apiKey?.trim() ? [p] : [];
        });
        void syncPrimaryProviderToNativeAI(cleanedProviders);
        return {
          ...currentState,
          providers: cleanedProviders,
          defaultSubscription: persisted.defaultSubscription,
          diagramSubscription: persisted.diagramSubscription,
          diagramSubscriptionModel: persisted.diagramSubscriptionModel,
        };
      },
    }
  )
);
