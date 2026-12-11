## ADDED Requirements

### Requirement: Original PDF figure explanation
The PDF reader SHALL locally preview the exact region selected from the original page and explain it without replacing it with a synthetic illustration.

#### Scenario: Explain an original figure
- **WHEN** a reader selects an original PDF figure and confirms a vision-model request
- **THEN** the model receives only the bounded image crop and task instructions, and valid numbered arrows align to the unchanged image with accessible text descriptions

#### Scenario: Invalid or insufficient output
- **WHEN** the model cannot locate reliable targets, or returns an invalid response
- **THEN** the application shows only valid typed output or a clear failure, keeps the crop visible, and never executes model-supplied drawing code or adds stock labels

### Requirement: Assert figure transfer policy
The application SHALL honor local-only and AI-excluded policies and SHALL disclose the chosen destination, image transfer and possible cost before requesting remote inference.

#### Scenario: Excluded or local-only source
- **WHEN** the document is AI-excluded or the resolved vision destination violates an active local-only restriction
- **THEN** no figure image is sent to that provider

#### Scenario: Preview, cancel or unsupported provider
- **WHEN** the reader only previews a crop, closes it, or has not configured a supported provider
- **THEN** the application does not send the image or make a paid fallback call
