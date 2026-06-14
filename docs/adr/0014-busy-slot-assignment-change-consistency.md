# ADR 0014: Busy Slot Assignment Changes Reuse Override/Wait Flow

- Status: Accepted
- Date: 2026-06-14

## Context
Busy slot already has launch contention policy (`Override` / `Wait`).
Assignment edits on running slots create same contention class.

## Decision
Use same popup policy for assignment changes on running slots:
- `Wait`: keep current assignment/run unchanged
- `Override`: interrupt current run, then apply new assignment
- If interrupt timeout occurs, old assignment remains until manual resolution

## Rationale
- Single, consistent operator mental model for contention.
- Avoid hidden deferred assignment semantics in early phases.

## Consequences
### Positive
- Predictable UX across launch and assignment actions.
- Lower cognitive overhead.

### Negative
- Extra prompt interaction for assignment edits during active runs.
