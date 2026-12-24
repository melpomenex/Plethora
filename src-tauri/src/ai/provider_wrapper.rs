//! Provider wrapper using enum dispatch instead of trait objects
//!
//! This approach avoids the `async_trait` Send issues by using concrete types.

use crate::ai::providers::{
    AnthropicProvider, ChatCompletionRequest, ChatCompletionResponse, LLMProvider, LLMProviderType,
    OllamaProvider, OpenAIProvider, OpenRouterProvider,
};
use serde::{Deserialize, Serialize};

/// AI provider enum that wraps all provider types
/// This is Send-safe because it uses concrete types instead of trait objects
pub enum AIProvider {
    OpenAI(OpenAIProvider),
    Anthropic(AnthropicProvider),
    OpenRouter(OpenRouterProvider),
    Ollama(OllamaProvider),
    /// DeepSeek, an OpenAI-compatible endpoint reached through OpenAIProvider.
    DeepSeek(OpenAIProvider),
    #[cfg(test)]
    Mock(Box<dyn LLMProvider>),
}

// Implement Debug for AIProvider
impl std::fmt::Debug for AIProvider {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            AIProvider::OpenAI(p) => f.debug_tuple("OpenAI").field(p).finish(),
            AIProvider::Anthropic(p) => f.debug_tuple("Anthropic").field(p).finish(),
            AIProvider::OpenRouter(p) => f.debug_tuple("OpenRouter").field(p).finish(),
            AIProvider::Ollama(p) => f.debug_tuple("Ollama").field(p).finish(),
            AIProvider::DeepSeek(p) => f.debug_tuple("DeepSeek").field(p).finish(),
            #[cfg(test)]
            AIProvider::Mock(_) => f.debug_tuple("Mock").finish(),
        }
    }
}

impl AIProvider {
    /// Get the provider type
    pub fn provider_type(&self) -> LLMProviderType {
        match self {
            AIProvider::OpenAI(_) => LLMProviderType::OpenAI,
            AIProvider::Anthropic(_) => LLMProviderType::Anthropic,
            AIProvider::OpenRouter(_) => LLMProviderType::OpenRouter,
            AIProvider::Ollama(_) => LLMProviderType::Ollama,
            AIProvider::DeepSeek(_) => LLMProviderType::DeepSeek,
            #[cfg(test)]
            AIProvider::Mock(provider) => provider.provider_type(),
        }
    }

    /// Send a chat completion request
    pub async fn chat_completion(
        &self,
        request: &ChatCompletionRequest,
    ) -> Result<ChatCompletionResponse, String> {
        match self {
            AIProvider::OpenAI(provider) => provider.chat_completion(request).await,
            AIProvider::Anthropic(provider) => provider.chat_completion(request).await,
            AIProvider::OpenRouter(provider) => provider.chat_completion(request).await,
            AIProvider::Ollama(provider) => provider.chat_completion(request).await,
            AIProvider::DeepSeek(provider) => provider.chat_completion(request).await,
            #[cfg(test)]
            AIProvider::Mock(provider) => provider.chat_completion(request).await,
        }
    }

    /// Check if the provider is available
    pub fn is_available(&self) -> bool {
        match self {
            AIProvider::OpenAI(provider) => provider.is_available(),
            AIProvider::Anthropic(provider) => provider.is_available(),
            AIProvider::OpenRouter(provider) => provider.is_available(),
            AIProvider::Ollama(provider) => provider.is_available(),
            AIProvider::DeepSeek(provider) => provider.is_available(),
            #[cfg(test)]
            AIProvider::Mock(provider) => provider.is_available(),
        }
    }

    /// Get model name
    pub fn model_name(&self) -> &str {
        match self {
            AIProvider::OpenAI(provider) => provider.model_name(),
            AIProvider::Anthropic(provider) => provider.model_name(),
            AIProvider::OpenRouter(provider) => provider.model_name(),
            AIProvider::Ollama(provider) => provider.model_name(),
            AIProvider::DeepSeek(provider) => provider.model_name(),
            #[cfg(test)]
            AIProvider::Mock(_) => "mock",
        }
    }

    /// Create provider from type and config
    pub fn from_config(
        provider_type: LLMProviderType,
        api_keys: &APIKeys,
        models: &ModelPreferences,
        local_settings: &LocalSettings,
    ) -> Result<Self, String> {
        match provider_type {
            LLMProviderType::OpenAI => {
                let is_custom_endpoint = local_settings
                    .openai_base_url
                    .trim()
                    .trim_end_matches('/')
                    != default_openai_base_url();
                let api_key = match api_keys
                    .openai
                    .as_ref()
                    .map(|k| k.trim())
                    .filter(|k| !k.is_empty())
                {
                    Some(key) => key.to_string(),
                    None if is_custom_endpoint => String::new(),
                    None => return Err("OpenAI API key not set".to_string()),
                };
                Ok(AIProvider::OpenAI(OpenAIProvider::with_base_url(
                    api_key,
                    models.openai_model.clone(),
                    local_settings.openai_base_url.clone(),
                )))
            }
            LLMProviderType::Anthropic => {
                let api_key = api_keys
                    .anthropic
                    .as_ref()
                    .ok_or("Anthropic API key not set")?
                    .clone();
                Ok(AIProvider::Anthropic(AnthropicProvider::new(
                    api_key,
                    models.anthropic_model.clone(),
                )))
            }
            LLMProviderType::OpenRouter => {
                let api_key = api_keys
                    .openrouter
                    .as_ref()
                    .ok_or("OpenRouter API key not set")?
                    .clone();
                Ok(AIProvider::OpenRouter(OpenRouterProvider::new(
                    api_key,
                    models.openrouter_model.clone(),
                )))
            }
            LLMProviderType::Ollama => {
                let model = models.ollama_model.clone();
                let ctx = local_settings
                    .ollama_model_context_windows
                    .as_ref()
                    .and_then(|map| map.get(&model).copied())
                    .or(local_settings.ollama_context_tokens)
                    .unwrap_or(crate::ai::llm_policy::STACK_B_CONTEXT_DEFAULT);
                Ok(AIProvider::Ollama(OllamaProvider::with_context_tokens(
                    local_settings.ollama_base_url.clone(),
                    model,
                    ctx,
                )))
            }
            LLMProviderType::DeepSeek => {
                let api_key = api_keys
                    .deepseek
                    .as_ref()
                    .ok_or("DeepSeek API key not set")?
                    .clone();
                Ok(AIProvider::DeepSeek(OpenAIProvider::with_base_url(
                    api_key,
                    models.deepseek_model.clone(),
                    local_settings.deepseek_base_url.clone(),
                )))
            }
        }
    }
}

/// API keys for different providers
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct APIKeys {
    pub openai: Option<String>,
    pub anthropic: Option<String>,
    pub openrouter: Option<String>,
    pub brave: Option<String>,
    pub deepseek: Option<String>,
}

fn default_deepseek_model() -> String {
    "deepseek-chat".to_string()
}

/// Model preferences
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelPreferences {
    pub openai_model: String,
    pub anthropic_model: String,
    pub openrouter_model: String,
    pub ollama_model: String,
    #[serde(default = "default_deepseek_model")]
    pub deepseek_model: String,
}

/// Local LLM settings
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalSettings {
    pub ollama_base_url: String,
    /// OpenAI-compatible endpoint for the OpenAI provider slot. The provider
    /// registry syncs custom endpoints here (e.g. Inception Mercury), so
    /// native Q&A/summarize/flashcards reach the same backend as chat.
    #[serde(default = "default_openai_base_url")]
    pub openai_base_url: String,
    /// OpenAI-compatible endpoint for the DeepSeek provider slot (editable in
    /// the provider registry).
    #[serde(default = "default_deepseek_base_url")]
    pub deepseek_base_url: String,
    /// Configured Ollama runtime context (`num_ctx`). Unset → Stack B uses 4096.
    #[serde(default)]
    pub ollama_context_tokens: Option<usize>,
    /// Optional per-model Ollama context overrides.
    #[serde(default)]
    pub ollama_model_context_windows: Option<std::collections::HashMap<String, usize>>,
}

fn default_openai_base_url() -> String {
    "https://api.openai.com/v1".to_string()
}

fn default_deepseek_base_url() -> String {
    "https://api.deepseek.com/v1".to_string()
}

impl Default for ModelPreferences {
    fn default() -> Self {
        Self {
            openai_model: "gpt-4o-mini".to_string(),
            anthropic_model: "claude-3-5-sonnet-20241022".to_string(),
            openrouter_model: "anthropic/claude-3.5-sonnet".to_string(),
            ollama_model: "llama3.2".to_string(),
            deepseek_model: default_deepseek_model(),
        }
    }
}

impl Default for LocalSettings {
    fn default() -> Self {
        Self {
            ollama_base_url: "http://localhost:11434".to_string(),
            openai_base_url: default_openai_base_url(),
            deepseek_base_url: default_deepseek_base_url(),
            ollama_context_tokens: None,
            ollama_model_context_windows: None,
        }
    }
}

/// AI configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AIConfig {
    /// Default provider to use
    pub default_provider: LLMProviderType,
    /// API keys for different providers
    pub api_keys: APIKeys,
    /// Model preferences
    pub models: ModelPreferences,
    /// Local LLM settings
    pub local_settings: LocalSettings,
}

impl Default for AIConfig {
    fn default() -> Self {
        Self {
            default_provider: LLMProviderType::OpenAI,
            api_keys: APIKeys::default(),
            models: ModelPreferences::default(),
            local_settings: LocalSettings::default(),
        }
    }
}
