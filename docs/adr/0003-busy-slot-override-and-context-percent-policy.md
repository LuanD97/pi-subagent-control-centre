# ADR 0003: Busy Slot Override Flow and Context % Display Policy

- Status: Accepted
- Date: 2026-06-14

## Context
Need behavior for launching runs on already-running slots and for showing context % in multi-slot grid.

## Decision
1. Busy-slot launch shows popup with actions:
   - `Override`
   - `Wait`
2. `Wait` keeps current run; new launch is cancelled.
3. `Override` flow:
   - send interrupt to current run
   - set slot state to `interrupting`
   - wait for stop confirmation up to timeout
   - on timeout: set `interrupt_timeout`, do not auto-start new run
4. Context % display:
   - hide in Phase 1 when reliable per-run metric unavailable
   - later implement per-run context % as `run token usage / model context window`
   - do not use session-level context % for per-slot display

## Rationale
- Prevents accidental overlapping logical ownership of slot.
- Keeps operator in control when interrupt is not confirmed.
- Avoids misleading telemetry in multi-run dashboard.

## Consequences
### Positive
- Clear operator intent at contention point.
- Safe failure mode on interrupt delays/stalls.
- Accurate context metric roadmap.

### Negative
- Extra UI step (popup) before launching on busy slot.
- Phase 1 lacks context % in some cases until per-run metrics wired.

## Notes
Timeout value configurable; current default recommendation is 10s.
