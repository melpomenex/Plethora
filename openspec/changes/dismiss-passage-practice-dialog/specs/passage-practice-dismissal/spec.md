## ADDED Requirements

### Requirement: Reader passage practice supports light dismissal
The reader passage practice dialog SHALL close on Escape or a click that begins and ends outside the dialog.

#### Scenario: Learner clicks inside or drags beyond the panel
- **WHEN** a pointer gesture begins inside the practice panel
- **THEN** the lesson remains open even if the gesture ends on the backdrop

#### Scenario: Source details are open
- **WHEN** the learner presses Escape while a nested source drawer is open
- **THEN** only the source drawer closes and the practice panel retains its state
