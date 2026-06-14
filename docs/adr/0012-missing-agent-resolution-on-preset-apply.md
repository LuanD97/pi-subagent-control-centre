# ADR 0012: Missing Agent Handling During Preset Apply

- Status: Accepted
- Date: 2026-06-14

## Context
Preset may reference agent definitions unavailable in current project/user environment.
Need safe behavior without silent substitution.

## Decision
1. Apply preset partially when missing agent encountered.
2. Affected slot becomes unresolved/placeholder with warning.
3. UI offers explicit substitute-agent selection for unresolved slot.
4. No automatic fuzzy fallback.

## Rationale
- Avoids silent behavior changes.
- Keeps successful assignments from preset.
- Gives operator direct recovery path.

## Consequences
### Positive
- Safe and transparent failure mode.
- Faster recovery than full preset failure.

### Negative
- Requires extra UI path for substitute selection.
- Introduces unresolved-slot state handling in preset workflow.
