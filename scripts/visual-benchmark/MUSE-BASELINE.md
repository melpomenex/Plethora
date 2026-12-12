# Muse Ember 1.1 learner baseline

This is separate from the offline SVG fixture benchmark. It sends 11 fixed,
synthetic learner questions to OpenRouter and replays each visible answer
through Plethora's production Document Q&A rendering path. It imports the app's
current inline-diagram instruction, with a short test-only tutor wrapper. It
does not exercise the app's provider transport, Assistant sidebar, Study Plans
lesson prompts, or native webviews. Run those explicitly before release.

Offline harness smoke test: `npm run test:diagram:muse`.

Live (Bash; never paste keys into chat or commit them):

```bash
read -rsp 'OpenRouter API key: ' OPENROUTER_API_KEY; echo
export OPENROUTER_API_KEY PLETHORA_MUSE_LIVE=1
npm run test:diagram:muse
unset OPENROUTER_API_KEY PLETHORA_MUSE_LIVE
```

If Chromium is installed by the OS, optionally set
`PLETHORA_TEST_CHROMIUM=/usr/bin/chromium`. Open the HTML report with
`./node_modules/.bin/playwright show-report`. Run an individual learner case
with `npm run test:diagram:muse -- --grep pulley`.

The harness requests only `meta/muse-ember-1.1:free` and caps input/output
prices at zero. It does not substitute a paid model if the free route is
unavailable. It blocks external browser requests and uses synthetic PubChem
responses with real reference identifiers and stereochemical SMILES. The
credential is used in the Node test process only; it is not passed to the page
or written to reports. The reports do contain synthetic questions and generated
answers, so keep the reports out of version control.

Visible-render assertions and screenshots are taken at 390 px and 1366 px.
The report includes the original answer, token usage, latency, and a
per-question correctness rubric. **A green run is not a semantic pass**:
check the screenshots and explanation against the rubric, especially pulley
rope routing, optical ray direction, opposite molecular configurations, and
the no-spoiler hint. A fixture pass or missing credential is not a live result.

## Paid GLM comparison

Run `bash scripts/visual-benchmark/run-glm.sh` for GLM 5.3 Flash on the
same cases. It asks for a key only when needed, sets an explicit price
ceiling of $0.10/M input and $0.25/M output, and writes a separate
`.playwright/glm-report` (the Muse report is unchanged). The GLM answer
budget is 6000 tokens instead of Muse's original 2800. This is a practical
comparison, not a controlled model-only A/B. The report records the cap,
latency, and actual provider usage. No alternate model is requested.
