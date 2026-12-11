## ADDED Requirements
### Requirement: Recognize verified OpenRouter image inputs
The figure picker SHALL recognize explicitly verified OpenRouter vision model IDs even if those IDs do not contain a vision marker. Matching SHALL NOT assume vision support for all models from a publisher.

#### Scenario: Configured Qwen Flash or Muse Ember
- **WHEN** an enabled and configured Qwen3.8 Flash or Muse Ember 1.1 Free provider is available and allowed by document policy
- **THEN** the provider is selectable and may receive exactly the previewed crop only after the reader confirms the disclosed request

#### Scenario: Text-only provider or restricted document
- **WHEN** the model is text-only, disabled, unconfigured, or blocked by document policy
- **THEN** the application does not transmit an image to that model
