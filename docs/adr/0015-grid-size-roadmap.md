# ADR 0015: Grid Size Default and Configurability Roadmap

- Status: Accepted
- Date: 2026-06-14

## Context
Initial product target is 6-slot control centre (3x2). Need stance on future scaling.

## Decision
- Phase 1 default grid is 3x2 (6 slots).
- Grid is treated as fixed in Phase 1 implementation.
- Future phases may add configurable rows/columns.

## Rationale
- Keeps MVP implementation and layout tuning manageable.
- Leaves path open for larger operator setups.

## Consequences
### Positive
- Fast delivery for initial use case.
- Forward-compatible design intent documented.

### Negative
- Early adopters needing >6 slots must wait for later phase.
