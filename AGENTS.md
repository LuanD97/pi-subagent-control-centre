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
- Show live stream/tool usage/context % for active runs.
- Running slots: red border.
- Inactive slots: gray placeholders.

## Delivery Strategy
- Phase 1: monitor-only (read-only).
- Phase 2: interactive keyboard controls.

## UX Constraints
- Assume keyboard-first interaction.
- Do not require mouse interactions.

## Documentation Rules
- Update `CONTEXT.md` when domain terms change.
- Add ADR in `docs/adr/` for hard-to-reverse architecture/product decisions.
- Keep ADRs concise and decision-focused.
