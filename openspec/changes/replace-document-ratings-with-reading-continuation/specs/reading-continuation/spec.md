## Purpose

Give readers a predictable next opportunity to continue unfinished documents across every reading surface.

## ADDED Requirements

### Requirement: One deliberate stop
Every whole-document reader SHALL implement the calendar and transitions in design sections 1–2 and single action owner in section 4. Activation of Continue later SHALL require one interaction without a grade, progress test or priority prompt.

#### Scenario: Lunch ends
- **WHEN** a reader stops on page 3 without a future gate
- **THEN** commit the anchor and tomorrow, expose Undo and advance exactly once in a queue

#### Scenario: Read ahead
- **WHEN** the reader continues early with a valid future instant
- **THEN** preserve the instant and show it instead of tomorrow

#### Scenario: Interruption
- **WHEN** a tab closes, a screen locks or a crash occurs
- **THEN** restore the last durable checkpoint without a new intent, grade or completion

### Requirement: Configurable reading controls and non-blocking confirmation
Whole-document reading controls SHALL dock to the bottom by default and allow a device-local choice of bottom, top, left or right independently of review ratings. Controls, accessible names and feedback SHALL use the active app locale. The queue SHALL show a brief saved notice without requiring dismissal and retain guarded Undo in Queue Settings after the notice disappears.

#### Scenario: A reader changes placement
- **WHEN** the reader chooses a new edge in Queue Settings
- **THEN** both Scroll Mode and Optimal Session use that edge after reopening, without changing extract or flashcard rating preferences

#### Scenario: A reader proceeds without dismissing the notice
- **WHEN** a reading decision advances the queue
- **THEN** the notice clears automatically, pauses while hovered or keyboard-focused, and remains undoable from Queue Settings without rewinding the queue

### Requirement: Explicit dates
Change SHALL be available even for null dates and SHALL offer Today, Tomorrow, +3, +7, Standard revisit and a strict custom calendar. The app SHALL describe eligibility without promising presentation.

#### Scenario: Manual override
- **WHEN** Today replaces a later date on a skipped row
- **THEN** clear suppression and arm today without looping in the current run

#### Scenario: Invalid calendar
- **WHEN** the date is 2027-02-29
- **THEN** reject without a write or navigation

#### Scenario: Advance or postpone
- **WHEN** a reader confirms a dated batch
- **THEN** apply each previewed target once, without jitter, sibling effects, memory writes or drift on replay

### Requirement: Skip without rating
Skip SHALL leave the gate intact, cancel pending Resume, suppress through today and remove boosted selection until day seven under section 2.

#### Scenario: Skipped twice
- **WHEN** a skipped paper is offered on Fair tomorrow and skipped again
- **THEN** move its display ticket once per offer and restart both calendar boundaries from the second skip

#### Scenario: Navigation alone
- **WHEN** the user swipes away without selecting Skip
- **THEN** record no skip or deferral

### Requirement: Independent lifecycle
The system SHALL enforce all exclusion flags separately. Done, Dismiss, Suspend and Park SHALL be reversible, non-destructive and independent of percentage, archive heuristics and child reviews.

#### Scenario: Read a finished source
- **WHEN** a completed parent is opened through an extract at 100 percent
- **THEN** allow access, retain annotations, leave the parent out of rotation and the child schedule unchanged

#### Scenario: Overlapping reasons
- **WHEN** a finished suspended document is restored
- **THEN** clear only Done and show the remaining suspension and date

#### Scenario: Schedule dismissal
- **WHEN** the user invokes Dismiss from Schedule
- **THEN** emit zero delete calls, retain all content and allow Undismiss

### Requirement: Accessible control ownership
Desktop, phone, embedded, media, standalone and Scroll surfaces SHALL follow design section 4, including visible date, priority access, failure recovery, keyboard, touch and screen reader behavior.

#### Scenario: Nested reader
- **WHEN** a phone user opens an EPUB in Scroll
- **THEN** expose one primary action without long press, keep text selection and volume scrolling and announce the result

#### Scenario: Lost write
- **WHEN** saving the position fails
- **THEN** keep the current reader, show retry, never claim a new date or advance
