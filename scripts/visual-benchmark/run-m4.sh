#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname -- "${BASH_SOURCE[0]}")/../.."
if [[ -x "$HOME/.local/share/mise/installs/node/26.13.1/bin/node" ]]; then
  export PATH="$HOME/.local/share/mise/installs/node/26.13.1/bin:$PATH"
fi
if [[ -z "${OPENROUTER_API_KEY:-}" ]]; then
  read -rsp "OpenRouter key: " OPENROUTER_API_KEY
  printf '\n'
fi
[[ -n "${OPENROUTER_API_KEY:-}" ]] || { echo 'OpenRouter key is required.' >&2; exit 2; }
export OPENROUTER_API_KEY PLETHORA_MUSE_LIVE=0 PLETHORA_GLM_LIVE=0 PLETHORA_M4_LIVE=1
export PLAYWRIGHT_HTML_OUTPUT_DIR=.playwright/m4-report PLAYWRIGHT_HTML_OPEN=never
if [[ -z "${PLETHORA_TEST_CHROMIUM:-}" && -x /usr/bin/chromium ]]; then export PLETHORA_TEST_CHROMIUM=/usr/bin/chromium; fi
mkdir -p .playwright/m4-gallery
json=$(mktemp .playwright/m4-run.XXXXXX.json)
trap 'rm -f "$json"' EXIT
node scripts/visual-benchmark/build-m4-gallery.mjs
status=0
PLAYWRIGHT_JSON_OUTPUT_FILE="$json" ./node_modules/.bin/playwright test muse-diagram-baseline --grep 'live learner baseline: minimax/' --workers=1 --output=.playwright/m4-results --reporter=list,html,json || status=$?
if [[ -s "$json" ]]; then
  node scripts/visual-benchmark/build-m4-gallery.mjs "$json"
else
  printf '%s\n' '{"suites":[]}' >"$json"
  node scripts/visual-benchmark/build-m4-gallery.mjs "$json"
fi
printf 'Gallery: %s\n' 'http://localhost:9325/'
exit "$status"
