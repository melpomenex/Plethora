## Context
The existing visual tutor already obtains an approved model route, validates a literal quote from the passage, and receives two structured questions. Reuse that path rather than adding another agent or chat endpoint.

## Decisions
- Reader selection entry opens a temporary lesson, not a chat turn or Study Plan. Opening the dialog does not generate anything.
- One approved generation task supplies two question stems, choices, answer keys, targeted feedback, an explanation, optional typed illustration, and bounded hints. The existing structured-output path may retry once. Only the reader flow requires both wrong-prediction nudges.
- The app controls phases locally. A wrong prediction gets a nudge and a retry; intentional review is available after an attempt. The Explain phase shows the correct choice and reasoning. The variation does not display prediction feedback, hints, or the previous drawing. Incorrect variation answers can be retried or reviewed after an attempt.
- On close or navigation, discard this short exercise and abort pending generation. The original document and read position stay in place.
- A matching quote indicates the exercise used the selected text, not that its conclusions have been independently fact-checked. Show a readable text-only exercise when no trusted diagram is available.

## Non-goals
No new study plan, long-term scores, chat auto-quiz, general simulation engine, or arbitrary executable diagrams.
