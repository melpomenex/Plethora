# Design

Reuse the PDF reader's rectangular region interaction and capture only canvas pixels within its intersection with the current original page. Bound the longest output dimension and PNG payload. Do not send or retain the rest of the PDF, title, page number, reading history, or selected coordinates with the model request. Keep the preview in memory for the lifetime of its dialog.

Use a single configured vision model, with no fallback model on failure. Apply strict-local/document policy before sending; read current settings again at confirmation. Use a constrained JSON response and application-rendered SVG arrows plus a numbered text list. Require visible evidence for annotations and instruct the model to omit uncertain targets. This cannot certify every visual observation; identify the explanation as AI interpretation.
