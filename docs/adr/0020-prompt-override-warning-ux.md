# ADR 0020: Prompt Override Warning Uses Inline Badge Plus Blocking Confirm

- Status: Accepted
- Date: 2026-06-14

## Context
Prompt precedence allows orchestrator launch prompt to override slot base prompt when conflicting.
Need warning UX that is visible and safe.

## Decision
When override is detected, show both:
1. Inline warning badge near launch action
2. Blocking one-time confirmation for that launch

## Rationale
- Inline warning gives persistent visual context.
- Blocking confirm prevents accidental override launches.
- One-time scope avoids repetitive prompts after explicit consent per launch.

## Consequences
### Positive
- Strong operator awareness and consent.
- Lower risk of unintended run behavior.

### Negative
- Extra step on override launches.
