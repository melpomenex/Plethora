# AI subscription connections

Go to **Settings → AI → AI subscriptions**. Pick a provider, connect it using
its own sign-in or plan key, select a model, and choose **Default chat**,
**Automatic diagrams**, or **Chat and diagrams**. You can pick a different
model for each role. **Manage connection** lets you undo a choice or remove the
connection. API-key and local models are configured separately. Plan choices do
not automatically power background jobs, Study Plan generation, or Learning Agent.

Cloud privacy rules still apply. Optional illustrations use only the typed
question from eligible General knowledge turns and only if a diagram helps.
A plan connection does not change document exclusions or Strict Local-Only AI.
When a plan refuses a request, Plethora does not reroute it to a paid API.

## Provider eligibility

| Provider | Connection | Release constraint |
| --- | --- | --- |
| ChatGPT eligible Plus/Pro | [Official Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) with plan-usage permission | Local Linux/macOS OSS preview, absent from regular builds by default. Maintainers can compile a local preview package with `PLETHORA_LOCAL_CHATGPT_PLAN_PREVIEW=1`; it works from its normal launcher. The runtime `PLETHORA_CHATGPT_PLAN_PREVIEW=1` override is still available for development. This connection requires a working OS keychain, but not Plethora’s global keychain opt-in. Ask OpenAI for access before offering plan usage in a paid or remotely hosted app. Identity-only permission does not enable generation. |
| GitHub Copilot | [Official CLI/SDK desktop sign-in](https://docs.github.com/en/copilot/how-tos/copilot-sdk/auth/authenticate) and a private local CLI profile | Local Linux/macOS preview, off by default (`PLETHORA_COPILOT_PLAN_PREVIEW=1`). Requires the compatible official CLI. Verify the CLI uses OS-protected credential storage before release. Uses [Copilot credits](https://docs.github.com/en/copilot/how-tos/copilot-sdk/features/usage-and-billing); account billing settings govern overage. The CLI owns credential storage. Not Microsoft 365 Copilot. |
| MiniMax M Plan | [Official third-party tool integration](https://platform.minimax.io/docs/m-plan/other-tools) with the user’s subscription key | A separate M Plan key and an enabled OS keychain are required. Enable the existing Plethora keychain opt-in with `PLETHORA_USE_KEYCHAIN=1` on supported test builds. Standard PAYG keys are not accepted. |
| Google Antigravity | [Unmodified official harness](https://antigravity.google/docs/faq/) signed in to the user’s Google plan | Automatic diagrams; separate Linux desktop chat is a gated preview. The [terms](https://antigravity.google/terms/) permit supported harness integration but prohibit using it as a raw model proxy. |

**Not connected:** Claude Pro/Max subscription credentials are not allowed for
[this kind of third-party embedding](https://code.claude.com/docs/en/legal-and-compliance);
use an Anthropic API key instead. [Perplexity API access](https://www.perplexity.ai/help-center/en/articles/11187416-which-perplexity-subscription-plan-is-right-for-you)
is separately billed. [Kimi web membership](https://www.kimi.com/en/help/kimi-api/api-troubleshooting)
is separate from the API; Kimi Code’s documented third-party development tool
support does not establish approval for study chat. Do not advertise ordinary
Microsoft 365 Copilot, Grok, or DeepSeek web accounts as plan connections
without a provider-documented entitlement for this use. [Qwen’s consumer plan
sign-in](https://qwenlm.github.io/qwen-code-docs/en/users/configuration/auth/) is
documented for Qwen Code and Agent. [Alibaba Model Studio’s plan
guide](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/more-tools)
limits the relevant plans to programming tools and OpenClaw-type agents.

## Antigravity chat and diagram preferences

Select **Google Antigravity**, check the existing official CLI connection, then
choose **Antigravity chat**, **Automatic diagrams**, or **Chat and diagrams**.
The **Diagram model** and **Diagram thinking level** select an available Gemini
variant for optional diagrams. They do not affect chat or edit CLI settings.

**Open Antigravity chat** is an opt-in Linux preview and is not enabled in normal builds. Live qualification is blocked until the isolated session can access only the official Antigravity credential. It starts a separate user-visible session when qualified. Choose its
model and thinking level before the first question; start a new chat to change
them. This uses the supported [Antigravity CLI streaming session](https://antigravity.google/docs/cli/headless/)
on Linux and does not route ordinary Assistant, Document Q&A, Study Plans, or
background requests through Antigravity. It receives only text typed in that
session. No files, tools, or other chats are exposed. Thought events are not
displayed and do not count toward Plethora’s visible reply limit; Google still
accounts for its own usage. Extra-credit spending must remain off.

## Manual acceptance test

1. On a supported desktop test build, connect an eligible account; complete consent in the provider’s browser flow. Choose a model and set it as Default chat. Ask a text question in Assistant and in Document Q&A.
2. Assign a **different** model for automatic diagrams. Ask “Why does a light ray come out parallel but shifted after passing through a slab of glass?” in a fresh, source-free General knowledge turn. Inspect the SVG and its attribution. If the main model drew it itself, no optional second call is expected.
3. Set Strict Local-Only AI or use a Local-Only document. Verify no prompt reaches a subscription connection. Disconnect or deny plan usage and verify the app does not retry through another paid provider.
4. Verify Cancel, quota exhaustion and expired authorization, and restart the packaged app to check connection persistence. Verify that native mobile still gives working alternatives rather than offering desktop-only login.
