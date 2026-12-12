#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname -- "${BASH_SOURCE[0]}")/../.."
if [[ -x "$HOME/.local/share/mise/installs/node/26.13.1/bin/node" ]]; then
  export PATH="$HOME/.local/share/mise/installs/node/26.13.1/bin:$PATH"
fi
command -v node >/dev/null
command -v npm >/dev/null
if [[ -z "${OPENROUTER_API_KEY:-}" ]]; then
  read -rsp "OpenRouter key: " OPENROUTER_API_KEY
  printf '\n'
fi
[[ -n "${OPENROUTER_API_KEY:-}" ]] || { echo 'OpenRouter key is required.' >&2; exit 2; }
export OPENROUTER_API_KEY PLETHORA_MUSE_LIVE=0 PLETHORA_GLM_LIVE=1
export PLAYWRIGHT_HTML_OUTPUT_DIR=.playwright/glm-report PLAYWRIGHT_HTML_OPEN=never
if [[ -z "${PLETHORA_TEST_CHROMIUM:-}" && -x /usr/bin/chromium ]]; then export PLETHORA_TEST_CHROMIUM=/usr/bin/chromium; fi
exec npm run test:diagram:muse -- "$@"
