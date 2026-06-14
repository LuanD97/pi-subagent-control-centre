# ADR 0002: Preset Application Clears Unmatched Slots

- Status: Accepted
- Date: 2026-06-14

## Context
Applying a Team Preset to fixed 6-slot grid can leave slots not explicitly set by preset.
Need deterministic behavior for these unmatched slots.

## Decision
When applying a preset, any slot not specified by preset is cleared:
- Assignment removed
- Slot shows gray placeholder

In short: preset apply is full replacement for slot assignments.

## Rationale
- Deterministic, reproducible team setup.
- Avoid stale hidden assignments from previous presets.
- Easier mental model for new users: "preset defines full board state."

## Consequences
### Positive
- No ambiguous leftover assignments.
- Easier debugging and support.
- Better automation/testability.

### Negative
- User may lose manual assignments when applying partial preset.
- Requires explicit save/new preset if mixed setup desired.

## Follow-up
Optional future UX enhancement:
- "Apply mode" toggle: Replace (default) vs Merge.
- Keep Replace as safe default.
