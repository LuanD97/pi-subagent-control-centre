# AGENTS.md — Subagent Control Centre

## Scope
Instructions for agents working in this repo.

## Communication
- Default style: `/caveman` unless user asks otherwise.
- Keep explanations short, technically precise.

## Domain Language
- Use terms from `CONTEXT.md` exactly:
  - Slot, Assignment, Run, Run ID, Team Preset, Placeholder
- Do not replace with ambiguous synonyms like "worker box" or "job tile" in specs.

## Product Intent
- Build Pi TUI extension for 6-slot (3x2) subagent control grid.
- Agent names at top of each slot.
- Show live stream/tool usage for active runs.
- Live stream preview in tile: latest 1 line only.
- Line prefix uses compact relative timestamp from run start (`+12s`, `+3m`, `+1h`).
- Event tags: `[assistant]`, `[tool:<name>]`, `[state]`, `[system]`.
- Do not show thinking stream in tile line.
- Show slot lifecycle badge near tile header.
- Context %: hide until reliable per-run metric is available; later use per-run usage/window.
- Launches use forked context from orchestrator session.
- Orchestrator prompt can override slot base prompt for current run; show warning.
- Running slots: red border.
- Inactive slots: gray placeholders.

## Delivery Strategy
- Phase 1: monitor + launch only.
- Phase 2: interactive keyboard controls.

## Busy Slot Override Policy
- Launch on busy slot must prompt: `Override` or `Wait`.
- `Wait` cancels new launch.
- `Override` interrupts current run first.
- If interrupt not confirmed by timeout, set `interrupt_timeout`; do not auto-start replacement run.

## UX Constraints
- Assume keyboard-first interaction.
- Do not require mouse interactions.

## Documentation Rules
- Update `CONTEXT.md` when domain terms change.
- Add ADR in `docs/adr/` for hard-to-reverse architecture/product decisions.
- Keep ADRs concise and decision-focused.
- Canonical slot states must be kept in docs and code in sync.
