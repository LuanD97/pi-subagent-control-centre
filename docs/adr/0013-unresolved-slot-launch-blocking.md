# ADR 0013: Unresolved Slot Badge and Launch Blocking

- Status: Accepted
- Date: 2026-06-14

## Context
Preset application may produce unresolved slots when referenced agents are missing.
Need clear operator signal and safe launch behavior.

## Decision
1. Unresolved slot shows badge text: `UNRESOLVED`.
2. Launching a run from unresolved slot is blocked.
3. User must map/select substitute valid agent before launch.

## Rationale
- Prevents phantom/no-op runs.
- Keeps state machine and execution semantics explicit.
- Aligns with no silent fallback policy.

## Consequences
### Positive
- Safer execution control.
- Faster diagnosis of configuration drift.

### Negative
- Adds pre-launch step when environments diverge from preset definitions.
