import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { generateId } from '../utils/id';
import type { ModelInfo } from '../api/llm';
import type { ContextWindowPreset } from '../api/llm/policy';
import {
  isSubscriptionProvider,
  normalizeOpenAICompatibleBaseUrl,
  providerAllowsKeylessAccess,
  type ConfiguredLLMProvider,
  type SubscriptionProvider,
} from '../utils/llmProviderUtils';
import { invokeCommand, isNativeMobile, isTauri } from '../lib/tauri';
import { vaultGetSecret, vaultSetSecret } from '../lib/secureVault';

const LLM_KEYS_VAULT_ACCOUNT = 'llm-providers-keys';
let vaultBackedKeys = false;

async function persistProviderKeysToVault(providers: LLMProviderConfig[]): Promise<void> {
  if (!isTauri()) return;
  const keyMap: Record<string, string> = {};
  for (const p of providers) {
    if (!isSubscriptionProvider(p.provider) && p.apiKey?.trim()) {
      keyMap[p.id] = p.apiKey;
    }
  }
  const ok = await vaultSetSecret(LLM_KEYS_VAULT_ACCOUNT, JSON.stringify(keyMap));
  if (ok) {
    vaultBackedKeys = true;
    // Trigger re-persist so localStorage strips plaintext keys.
    useLLMProvidersStore.setState((s) => ({ providers: [...s.providers] }));
  }
}

async function hydrateProviderKeysFromVault(legacyProviders: LLMProviderConfig[]): Promise<void> {
  if (!isTauri()) return;
  const raw = await vaultGetSecret(LLM_KEYS_VAULT_ACCOUNT);
  let vaulted: Record<string, string> = {};
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        vaulted = parsed as Record<string, string>;
        vaultBackedKeys = true;
      }
    } catch {
      // Ignore corrupt vault payload
    }
  }
  let migrated = false;
  for (const p of legacyProviders) {
    if (!isSubscriptionProvider(p.provider) && p.apiKey?.trim() && !vaulted[p.id]) {
      vaulted[p.id] = p.apiKey;
      migrated = true;
    }
  }
  if (migrated) {
    const ok = await vaultSetSecret(LLM_KEYS_VAULT_ACCOUNT, JSON.stringify(vaulted));
    if (ok) vaultBackedKeys = true;
  }
  if (Object.keys(vaulted).length > 0) {
    useLLMProvidersStore.setState((state) => {
      const next = state.providers.flatMap((p) => {
        if (isSubscriptionProvider(p.provider)) return [p];
        const key = vaulted[p.id] || p.apiKey;
        return providerAllowsKeylessAccess(p.provider, p.baseUrl) || key?.trim()
          ? [{ ...p, apiKey: key }]
          : [];
      });
      void syncPrimaryProviderToNativeAI(next);
      return { providers: next };
    });
  }
}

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
  /** Combined ChatGPT assignment, scoped to the saved plan model. */
  diagramReviewModel?: string;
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
  defaultProviderId?: string;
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

  const nativeProviderKey = provider.provider === 'custom' ? 'openai' : provider.provider;

  let succeeded = true;
  try {
    if (provider.provider !== 'ollama' && provider.apiKey.trim()) {
      try {
        await invokeCommand('set_api_key', {
          provider: nativeProviderKey,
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
    const modelKey = `${nativeProviderKey}_model` as keyof typeof models;
    models[modelKey] = provider.model;

    const apiKeys: Record<string, string> = {};
    if (provider.provider !== 'ollama' && provider.apiKey.trim()) {
      apiKeys[nativeProviderKey] = provider.apiKey;
    }

    const normalizedOpenAiBaseUrl =
      (provider.provider === 'openai' || provider.provider === 'custom') && provider.baseUrl?.trim()
        ? normalizeOpenAICompatibleBaseUrl(provider.baseUrl)
        : 'https://api.openai.com/v1';

    try {
      await invokeCommand('set_ai_config', {
        config: {
          default_provider: {
            openai: 'OpenAI',
            anthropic: 'Anthropic',
            openrouter: 'OpenRouter',
            ollama: 'Ollama',
            deepseek: 'DeepSeek',
            custom: 'OpenAI',
          }[provider.provider],
          api_keys: apiKeys,
          models,
          local_settings: {
            ollama_base_url: provider.provider === 'ollama'
              ? (provider.baseUrl || 'http://localhost:11434').replace(/\/v1\/?$/, '')
              : 'http://localhost:11434',
            // OpenAI-compatible custom endpoints (e.g. oMLX, llama.cpp, Inception Mercury) must
            // reach the native Q&A/summarize/flashcard commands too, not just chat.
            openai_base_url: normalizedOpenAiBaseUrl,
            deepseek_base_url: provider.provider === 'deepseek' && provider.baseUrl?.trim()
              ? normalizeOpenAICompatibleBaseUrl(provider.baseUrl)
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

type SavedProviders = Pick<LLMProvidersState, "providers" | "defaultProviderId" | "defaultSubscription" | "diagramSubscription" | "diagramSubscriptionModel">;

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
        const all = get().providers;
        void persistProviderKeysToVault(all);
        return syncPrimaryProviderToNativeAI(all);
      },

      updateProvider: (id, updates) => {
        set((state) => ({
          providers: state.providers.map((p) =>
            p.id === id ? { ...p, ...updates } : p
          ),
          ...(updates.enabled === false && (state.defaultProviderId === id ||
            (!state.defaultProviderId && state.providers.some(p => p.id === id && p.provider === state.defaultSubscription)))
            ? { defaultProviderId: undefined, defaultSubscription: undefined } : {}),
        }));
        const all = get().providers;
        void persistProviderKeysToVault(all);
        return syncPrimaryProviderToNativeAI(all);
      },

      removeProvider: (id) => {
        set((state) => ({
          providers: state.providers.filter((p) => p.id !== id),
          ...(state.defaultProviderId === id ||
            (!state.defaultProviderId && state.providers.some(p => p.id === id && p.provider === state.defaultSubscription))
            ? { defaultProviderId: undefined, defaultSubscription: undefined } : {}),
        }));
        const all = get().providers;
        void persistProviderKeysToVault(all);
        void syncPrimaryProviderToNativeAI(all);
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
        providers: (vaultBackedKeys || isNativeMobile())
          ? state.providers.map((p) => (p.apiKey ? { ...p, apiKey: '' } : p))
          : state.providers,
        defaultProviderId: state.defaultProviderId,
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
        // Remove providers with empty API keys only when the configured endpoint really requires one
        // (on Tauri, keys may live in OS secure storage and hydrate asynchronously).
        const cleanedProviders = persisted.providers.flatMap((p) => {
          if (isSubscriptionProvider(p.provider)) {
            return isTauri() && p.model ? [{ ...p, apiKey: "", baseUrl: undefined }] : [];
          }
          return isTauri() || providerAllowsKeylessAccess(p.provider, p.baseUrl) || p.apiKey?.trim() ? [p] : [];
        });
        void syncPrimaryProviderToNativeAI(cleanedProviders);
        void hydrateProviderKeysFromVault(cleanedProviders);
        return {
          ...currentState,
          providers: cleanedProviders,
          defaultProviderId: persisted.defaultProviderId,
          defaultSubscription: persisted.defaultSubscription,
          diagramSubscription: persisted.diagramSubscription,
          diagramSubscriptionModel: persisted.diagramSubscriptionModel,
        };
      },
    }
  )
);
