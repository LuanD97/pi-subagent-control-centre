# ADR 0008: Tool Counter Format is Completed/Started

- Status: Accepted
- Date: 2026-06-14

## Context
Header tool counter needs to show both progress and load for active runs.

## Decision
Use `completed/started` counter format in header:
- Example: `tools: 3/5`
- First number = completed tool calls
- Second number = started tool calls

## Rationale
- Highlights progress directly.
- Still exposes backlog/in-flight gap (`started - completed`).
- Matches operator request.

## Consequences
### Positive
- Better progress readability at glance.
- Preserves concurrency signal.

### Negative
- Requires clear internal event accounting for started vs completed.
