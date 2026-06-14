# ADR 0018: Phase 1 Scope Includes Launch-Only Controls

- Status: Accepted
- Date: 2026-06-14

## Context
Initial roadmap set Phase 1 as read-only monitor, but user needs immediate utility from dashboard.

## Decision
Phase 1 includes launch-only interaction:
- Allowed: launch run from assigned slot
- Not allowed in Phase 1: interrupt/resume/retry and other run-control actions

Phase 2 adds broader control actions.

## Rationale
- Delivers practical value early.
- Keeps risky control surface constrained.

## Consequences
### Positive
- Dashboard useful from day one.
- Lower complexity than full control implementation.

### Negative
- Partial interaction model may require clear UI affordances to avoid confusion.
