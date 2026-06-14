# Subagent Control Centre — Context Language

## Purpose
Define shared domain language for Pi TUI extension showing 6-slot subagent control grid.

## Core Terms

| Term | Meaning |
|---|---|
| Slot | Fixed tile position in grid. Default 6 slots (3 columns x 2 rows). |
| Assignment | Agent definition bound to slot (example: `planner`, `reviewer-lite`). |
| Run | One execution instance for assigned slot. Has unique run id and lifecycle state. |
| Run ID | Unique identifier for one run instance, used for status/stream/control calls. |
| Team Preset | Saved bundle of slot assignments to apply quickly. |
| Placeholder | Gray tile shown when slot unassigned or assigned but inactive. |

## Slot State Model

| State | Condition | Visual |
|---|---|---|
| Empty | No assignment in slot | Gray placeholder |
| Assigned Idle | Assignment exists, no active run | Gray tile with agent name |
| Running | Active run exists | Red border, live stream/tool usage/context % |
| Finished | Run completed | Neutral tile + result summary |
| Failed | Run ended with error | Warning/error style + last error |

## Grid Behavior
- Grid fixed: 3 columns x 2 rows by default.
- Slots are "eligible" positions; they exist even with no assignment.
- User can populate via Team Preset or manual per-slot assignment.
- Preset apply can overwrite current assignments based on chosen policy.

## Planned Interaction Phases
- Phase 1: read-only monitor (no control actions).
- Phase 2: interactive controls (keyboard-first): select slot, interrupt/resume/retry.

## Input Model
- Primary: keyboard input.
- Mouse click support: not assumed in current extension API docs; design keyboard-first.
