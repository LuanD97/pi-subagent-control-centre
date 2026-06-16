# Slash Command Reference

Authoritative glossary for Subagent Control Centre slash commands.

## Glossary

| Term | Meaning |
|---|---|
| Role | Agent definition bound to Slot. It names which subagent runs in that Slot. |
| Slot shorthand | In commands, `1` means `slot-1`, `2` means `slot-2`, up to `6` means `slot-6`. |

## Command cull

| Command | Status | Why |
|---|---|---|
| `/scc-state` | Keep | Main diagnostics / refresh. |
| `/scc-slot <1..6>` | Keep | Inspect one Slot. |
| `/scc-preset-list` | Keep | Discover Team Presets. |
| `/scc-preset-preview [name] [--expand]` | Keep | Preview preset before deploy. |
| `/scc-deploy <preset\|1..6> [prompt] [--mode chain\|parallel]` | Keep | Main orchestration path; handles preset deploy and single-Slot launch. |
| `/scc-role-pick <1..6>` | Keep / menu-only | Role selection escape hatch; also fixes unresolved Slots; menu-only once keyboard UI lands. |
| `/scc-preset-preview-clear` | Hide | Cleanup utility. |
| `/scc-log-path` | Hide | Debug aid. |
| `/scc-assignment-scope` | Delete | Internal policy; not user-facing. |
| `/scc-assignment-scope-set <project\|user\|both>` | Delete | Internal policy; not user-facing. |
| `/scc-reset` | Delete | Dev-only reset. |
| `/scc-event <json>` | Delete | Test harness only. |
| `/scc-preset-apply [name]` | Delete | Subsumed by deploy. |
| `/scc-launch <1..6> [prompt]` | Delete | Subsumed by deploy. |
| `/scc-assign <1..6> <assignment>` | Delete | Replaced by Role picker / menu flow. |
| `/scc-assign-pick <1..6>` | Delete | Replaced by Role picker / menu flow. |

## UI direction

Planned Control Centre UX should not stay CLI-only.
Target interaction shape:
- arrow keys move focus
- Enter opens action menu
- after preset preview, arrow keys can move between Slots
- Enter can open per-Slot prompt view/edit popup before deploy
- popup is live prompt only; no diff/original display
- edits are one-off overrides for current deploy/run, not preset mutation
- top-level objective stays fixed; to change it, restart deploy with new prompt
- deploy ends in inline final review panel inside Control Centre
- final review shows only preset + mode, Slot map, and target branch
- branch/worktree plan sits behind a separate `<parallel plan>` popup screen
- popup shows all 6 Slots in parallel deploy, including read-only and mutating entries
- Slot line format: `slot-1 → planner [branch: scc/research-spike/slot-1]`
- parallel mode fixed to 6 Slots for now; larger fan-out is future extension work
- chain mode Slot screen shows tiny step number at top-right of each Slot box, aligned to Slot identity (example: step 1 in slot 1, step 2 in slot 2)
- if chain has >6 steps, execute first 6, then clear Slots and prompt user to confirm remainder before repopulating Slot 1..6 with next steps
- Confirm is a navigable action in that panel; Enter launches deploy
- slash commands remain available as backend/power-user entry points

## Notes

- Current command names use `scc-` prefix.
- `Slot`, `Role`, `Run`, and `Team Preset` keep repo domain language.
- If a command gets culled later, keep row in this doc until replacement path exists.
