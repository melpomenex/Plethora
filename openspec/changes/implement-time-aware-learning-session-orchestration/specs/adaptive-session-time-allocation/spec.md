## Purpose

Allocate and redistribute active time through the ranked learning plan as the session progresses.

## ADDED Requirements

### Requirement: Deterministic remaining plan
Runtime allocations SHALL remain distinct from estimates and SHALL fit the actual remaining budget. The planner SHALL reuse DAQE inputs and ranking, preserve completed work and explicit choices, and recalculate at meaningful boundaries or user request.

#### Scenario: Review ends early
- **WHEN** the due batch is exhausted before its allocation
- **THEN** the elapsed review time remains fixed and pending eligible work may use the freed time.

#### Scenario: Eligible work runs out
- **WHEN** no eligible successor can launch
- **THEN** the session presents an exit without repeatedly retrying the same activity.
