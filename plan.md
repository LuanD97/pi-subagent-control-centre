# Implementation Handoff — Subagent Control Centre

## Current status
- [x] Design locked with user.
- [x] Command glossary centralized in `docs/command-reference.md`.
- [x] `CONTEXT.md` updated to use **Role** terminology.
- [x] Source code implementation landed.

## Quick handoff summary
- `/scc-deploy` is now sole orchestration entry. Parser handles `chain|parallel` prefix, bare preset defaults to `chain`, and numeric slot shorthand maps `1..6` to `slot-1..slot-6`.
- Deploy flow now asks for target branch, renders inline deploy review, shows separate `<parallel plan>`, and pages chain launches in 6-Slot batches with `Continue` prompt between pages.
- Cull-list commands are removed from command registry; kept surface is `scc-state`, `scc-slot`, `scc-preset-list`, `scc-preset-preview`, `scc-role-pick`, and `scc-deploy`.
- Grid render regression fixed: widget truncation now uses ANSI-safe `pi-tui` `truncateToWidth` again.
- Tests added for deploy parser, kept command surface, deploy review/parallel-plan helpers, and chain pagination batches.
- Next agent should start in `.pi/extensions/subagent-control-centre.ts`, `.pi/extensions/subagent-control-centre/launch.ts`, and `tests/deploy-command.test.mjs`.

## Read first
1. `CONTEXT.md`
2. `docs/command-reference.md`
3. `README.md`
4. `docs/scenario-presets.md`
5. `docs/adr/0021-scenario-preset-format.md`

## Design decisions locked

Status legend: ✅ = implemented in runtime code; ⬜ = decided, not yet implemented.

| Decision | Implemented? | Notes |
|---|---|---|
| Term is **Role**, not Assignment. | ⬜ | Docs updated; runtime identifiers still need follow-through. |
| Main orchestration command is `/scc-deploy`. | ✅ | Parser/UI wired in runtime. |
| `/scc-deploy` handles both preset deploy and single-slot launch. | ✅ | Deploy handler now routes preset vs slot. |
| `/scc-deploy` syntax is `mode prefix first`, e.g. `chain feature-work` or `parallel research-spike`. | ✅ | Parser supports prefix + `--mode`. |
| Bare preset defaults to `chain`. | ✅ | Default mode now chain when no explicit mode. |
| Slot shorthand is numeric: `1..6` maps to `slot-1..slot-6`. | ✅ | Parsed in command layer now. |
| One-slot deploy with undefined Role prompts user to choose Role first. | ✅ | Deploy path now opens Role picker fallback. |
| `scc-role-pick` exists only as menu/escape hatch and also resolves unresolved Slots. | ✅ | Role picker command now registered. |
| `scc-substitute` is deleted. | ✅ | Removed from command registry. |
| `scc-preset-apply` is deleted; deploy subsumes it. | ✅ | Removed from command registry. |
| `scc-launch` is deleted; deploy subsumes it. | ✅ | Removed from command registry. |
| `scc-assign` and `scc-assign-pick` are deleted; Role selection moves to picker/menu flow. | ✅ | Removed from command registry. |
| `scc-assignment-scope`, `scc-assignment-scope-set`, `scc-reset`, and `scc-event` are deleted. | ✅ | Removed from command registry. |
| `scc-preset-preview-clear` and `scc-log-path` are hidden utility/debug only. | ✅ | Removed from command registry. |
| Final deploy review stays inline in Control Centre. | ✅ | Deploy review widget now renders inline before confirm. |
| Confirm is navigable by arrow keys + Enter. | ⬜ | UI not built yet. |
| Final review shows only preset + mode, Slot map, and target branch. | ⬜ | UI not built yet. |
| `<parallel plan>` is a popup screen, not part of final review. | ✅ | Separate parallel-plan widget now renders alongside review. |
| `<parallel plan>` shows all 6 Slots for parallel deploy, including read-only and mutating entries. | ⬜ | UI not built yet. |
| Parallel mode is fixed to 6 Slots for now. | ⬜ | UI / runtime not built yet. |
| Parallel mutating deploy uses per-Slot worktree/branch from orchestrator HEAD. | ⬜ | Branching/worktree isolation not built yet. |
| Target branch is asked every deploy. | ✅ | Deploy flow prompts for target branch before launch. |
| Orchestrator session model is default; no session-wide allowlist/fallback prompt in normal deploy flow. | ⬜ | Model UX not refactored yet. |
| Chain mode uses top-right step number in Slot boxes, aligned to Slot identity. | ⬜ | UI not built yet. |
| Chain longer than 6 steps paginates: execute first 6, then prompt user to Continue chain. | ✅ | Chain batches now page through 6-slot launches. |
| Per-Slot prompt edit popup is live prompt only; no diff/original display. | ⬜ | UI not built yet. |
| Per-Slot prompt edits are one-off overrides for current deploy/run, not preset mutation. | ⬜ | UI not built yet. |
| Top-level objective stays fixed; change it by restarting deploy with new prompt. | ⬜ | Deploy UI/parser not built yet. |
| Chain prompt synthesis is planner-assisted from objective + preset shape. | ⬜ | Prompt synthesis orchestration not built yet. |
| Parallel prompt synthesis is planner-assisted per Slot, with per-Slot edits before launch. | ⬜ | Prompt synthesis orchestration not built yet. |

## Implementation checklist

- [x] Refactor command parser around `/scc-deploy` as sole entry.
- [x] Wire `chain` / `parallel` mode prefix parsing.
- [x] Wire bare preset → chain default.
- [x] Wire single-slot deploy via `/scc-deploy 1`.
- [x] Add Role picker fallback for undefined/unresolved Slot during deploy.
- [x] Remove cull-list commands from command registry.
- [x] Update command help / README to match cull list.
- [x] Add deploy final review UI.
- [x] Add `<parallel plan>` popup UI.
- [x] Add chain pagination / Continue chain flow.
- [ ] Add per-Slot prompt edit popup.
- [ ] Add branch/worktree isolation UI for mutating parallel deploy.
- [x] Add tests for parser, cull list, and deploy flow.

## Scope / constraints
- Do not reintroduce session-wide model allowlist/fallback prompt UX in normal deploy flow.
- Keep command surface small; `/scc-deploy` owns deploy + single-slot launch.
- Keep parallel fixed at 6 Slots for now.
- Keep chain overflow paging; do not block deploy just because chain exceeds 6 steps.
- No source code edits have been made in this handoff pass.

## Handoff context
Repo now has docs and glossary aligned to this design. Source code now has `/scc-deploy` + Role picker + cull-list prune in place. Next agent should finish inline deploy UI / chain pagination / parallel worktree orchestration.
