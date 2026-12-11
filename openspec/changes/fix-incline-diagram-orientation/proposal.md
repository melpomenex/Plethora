## Why
The incline illustration is always drawn rising right even when the answer describes a left-rising ramp. The screenshot also shows the normal force pointing the wrong way for the described geometry.

## What Changes
Carry the uphill direction in the typed visual payload and calculate geometry and normal force from it. Recover unambiguous direction from the prose of legacy chat diagrams, and don't display a figure that contradicts an explicit, unambiguous single-ramp description.

## Capabilities
### New Capabilities
- `incline-diagram-orientation`: Draw supported inclines in either orientation.

## Impact
Shared tuition renderer, model instructions, chat visual parser, and saved answer compatibility.

The shared first-answer instructions favor a supported diagram when it improves understanding, rather than waiting for an explicit drawing request.
