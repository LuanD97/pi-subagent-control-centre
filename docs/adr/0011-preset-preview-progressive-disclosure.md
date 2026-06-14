# ADR 0011: Preset Preview Uses Progressive Disclosure

- Status: Accepted
- Date: 2026-06-14

## Context
Preset picker must help quick selection without overloading small TUI space.

## Decision
1. Default preset preview shows names only:
   - `slot -> agent`
2. Optional expand action reveals richer metadata:
   - agent description/model (Phase 2 enhancement)

## Rationale
- Fast scan by default.
- Keeps picker compact.
- Still supports deeper inspection on demand.

## Consequences
### Positive
- Cleaner picker UI for new users.
- Scales better with many presets.

### Negative
- Extra key/action needed for deeper metadata.
