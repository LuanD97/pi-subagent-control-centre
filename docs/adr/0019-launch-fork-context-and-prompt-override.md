# ADR 0019: Slot Launch Uses Forked Context and Prompt Override Warning

- Status: Accepted
- Date: 2026-06-14

## Context
User wants each subagent launch to inherit main conversation context while allowing orchestrator to provide run-specific prompt at launch.

## Decision
1. Slot launches execute in `context: fork` from main orchestrator conversation snapshot.
2. Launch includes orchestrator-provided per-run prompt.
3. If launch prompt conflicts with slot base prompt/template, launch prompt wins for that run.
4. UI shows explicit warning whenever launch prompt overrides slot base prompt intent.

## Rationale
- Forked context preserves relevant conversation state without mutating orchestrator baseline.
- Run-level prompt keeps execution flexible for ad-hoc direction.
- Explicit warning avoids silent behavior drift.

## Consequences
### Positive
- Strong context continuity for subagents.
- High operator control per run.
- Transparent conflict handling.

### Negative
- Needs conflict detection/warning logic.
- Prompt precedence must be communicated clearly in UI.
