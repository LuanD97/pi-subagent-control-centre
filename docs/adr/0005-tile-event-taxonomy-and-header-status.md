# ADR 0005: Tile Event Taxonomy, Thinking Suppression, and Header Status Badge

- Status: Accepted
- Date: 2026-06-14

## Context
Need clear, compact semantics for per-tile 1-line stream and quick visibility of slot lifecycle transitions.

## Decision
1. Tile event line uses tagged event taxonomy:
   - `[assistant]` for subagent model output stream
   - `[tool:<name>]` for tool activity snippets
   - `[state]` for lifecycle transitions
   - `[system]` for control-plane notices
2. Thinking stream is suppressed in tile line.
3. Lifecycle state is shown near tile header as compact status badge (in addition to event line updates).

## Rationale
- Tagged line preserves provenance while staying compact.
- Suppressing thinking avoids noise and sensitive internal trace display.
- Header-adjacent status enables fast scan without waiting for line churn.

## Consequences
### Positive
- Operator can scan status and provenance quickly.
- Stable semantics for later detail pane expansion.

### Negative
- Less introspection depth in main grid.
- Requires separate detail view for deep diagnostics.
