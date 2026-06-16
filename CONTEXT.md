# Subagent Control Centre — Context Language

## Purpose
Define shared domain language for Pi TUI extension showing 6-slot subagent control grid.

## Core Terms

| Term | Meaning |
|---|---|
| Slot | Eligible tile entity with stable identity (`slot-1..n`) rendered in grid. Default visible grid 6 slots (3x2). |
| Slot ID | Stable identifier like `slot-1`, independent from row/column position. |
| Assignment | Agent definition bound to slot (example: `planner`, `reviewer`). |
| Run | One execution instance for assigned slot. Has unique run id and lifecycle state. |
| Run ID | Unique identifier for one run instance, used for status/stream/control calls. |
| Team Preset | Saved bundle of slot assignments plus execution mode and optional step/wave plan. |
| Placeholder | Gray tile shown when slot unassigned or assigned but inactive. |

## Slot State Model

| State | Condition | Visual |
|---|---|---|
| Empty | No assignment in slot | Gray placeholder |
| Assigned Idle | Assignment exists, no active run | Gray tile with agent name |
| Unresolved | Assignment reference missing/unmapped in current environment | Gray/warn tile with `UNRESOLVED` badge |
| Running | Active run exists | Red border, live stream/tool usage/context % when available |
| Finished | Run completed | Neutral tile + result summary |
| Failed | Run ended with error | Warning/error style + last error |
| Interrupting | Override requested, interrupt sent, waiting for stop | Warning/active transition indicator |
| Interrupt Timeout | Interrupt did not confirm stop within timeout | Warning style + timeout badge |

## Grid Behavior
- Grid default: 3 columns x 2 rows (6 slots).
- Phase 1 grid is effectively fixed to default.
- Future phases may allow configurable rows/columns while preserving slot model.
- Slots are "eligible" positions; they exist even with no assignment.
- User can populate via Team Preset or manual per-slot assignment.
- Team Preset may define execution mode: `chain` or `parallel`.
- Chain Preset uses ordered steps with optional human pause gates.
- Parallel Preset uses explicit waves with slot + agent pairs.
- Preset apply can overwrite current assignments based on chosen policy.
- Live stream preview in each tile shows last 1 line only.
- Slot lifecycle transition is also shown near tile header as compact status badge.
- Header includes tool-usage micro-counter per run in `completed/started` form (example: `tools: 3/5`).
- When blocked tool calls exist in current run, show compact blocked badge/counter.

## Planned Interaction Phases
- Phase 1: monitor + launch only.
  - Dashboard can launch runs from assigned slots.
  - No interrupt/resume/retry controls in this phase.
- Phase 2: interactive controls (keyboard-first): select slot, interrupt/resume/retry.

## Launch Context and Prompt Composition
- Slot launch runs subagent in `context: fork` from main orchestrator conversation snapshot at launch time.
- Orchestrator provides per-run launch prompt.
- If orchestrator prompt conflicts with slot base prompt/template, orchestrator prompt wins for that run.
- Override warning UX uses both:
  - inline badge near launch action
  - blocking one-time confirm for that launch

## Busy Slot Launch Policy
- If user launches on running slot, show popup: `Override` or `Wait`.
- `Wait`: keep current run, abort new launch.
- `Override`: send interrupt, move slot to `Interrupting`, wait for stop confirmation.
- If stop not confirmed within timeout, move slot to `Interrupt Timeout`; do not auto-start new run.

## Busy Slot Assignment-Change Policy
- If user changes assignment on running slot, use same popup: `Override` or `Wait`.
- `Wait`: keep current assignment/run unchanged.
- `Override`: interrupt current run first, then apply new assignment.
- If interrupt times out, keep old assignment until user resolves timeout state.

## Context % Policy
- Phase 1: hide context % when reliable per-run metric unavailable.
- Later target: per-run context % = `run token usage / model context window`.
- Do not show session-level context % per slot (misleading in multi-run grid).

## Input Model
- Primary: keyboard input.
- Mouse click support: not assumed in current extension API docs; design keyboard-first.

## Team Preset Storage
- Support both preset scopes:
  - project-local presets (repo-scoped) at `.pi/presets/subagent-teams.json`
  - user-global presets (personal/shared across repos) at `~/.pi/agent/presets/subagent-teams.json`
- Preset picker should show source label for each preset.
- Name collisions are not auto-resolved; show both entries with scope suffix.
- Preset preview defaults to mode + slot->agent names; optional expand shows steps/waves, inputs, outputs, and richer metadata.
- If preset references missing agent, apply unresolved slot state and offer substitute-agent selection.
- Unresolved slots use badge text `UNRESOLVED`.
- Unresolved slots cannot launch runs until mapped to valid agent.

## Tile Event Line Policy
- 1-line event feed uses tagged prefixes.
- Include compact relative timestamp prefix based on run start, e.g. `+12s`, `+3m`, `+1h`.
- On run start, emit synthetic first line: `+0s [state] running`.
- Allowed tags in Phase 1/2 baseline:
  - `[assistant]` model output stream from slot's subagent
  - `[tool:<name>]` tool execution snippets
  - `[state]` lifecycle changes
  - `[system]` control-plane notices
- Do not show thinking stream in tile line (`[thinking]` suppressed).

## State Schema Direction
- Keep stable canonical `state` enum.
- Allow future optional `substate` for finer-grained transitions without breaking UI contracts.

## Run Retention Policy
- Keep current active run data per slot.
- Retain snapshot of last 1 completed/terminated run per slot for quick inspection.
- Deeper history deferred to future detail/log features.
