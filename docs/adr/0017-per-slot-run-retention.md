# ADR 0017: Per-Slot Retention Keeps Last One Run Snapshot

- Status: Accepted
- Date: 2026-06-14

## Context
Need minimal historical context after run completion without heavy storage/UI complexity.

## Decision
Per slot, retain:
1. Current active run state/data (if any)
2. Snapshot of last one completed/terminated run

Do not implement deeper rolling history in initial phases.

## Rationale
- Supports immediate post-run inspection.
- Low memory and state-management overhead.
- Keeps detail-pane roadmap open.

## Consequences
### Positive
- Useful recent context with simple model.
- Easier implementation and testing.

### Negative
- Older run data lost unless external logs are captured.
