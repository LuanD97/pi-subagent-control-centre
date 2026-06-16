# Implementation Handoff — Subagent Control Centre

## Current status
- [x] Design locked with user.
- [x] Command glossary centralized in `docs/command-reference.md`.
- [x] `CONTEXT.md` updated to use **Role** terminology.
- [ ] Source code implementation still pending.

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
| Main orchestration command is `/scc-deploy`. | ⬜ | Parser/UI still pending. |
| `/scc-deploy` handles both preset deploy and single-slot launch. | ⬜ | Not wired yet. |
| `/scc-deploy` syntax is `mode prefix first`, e.g. `chain feature-work` or `parallel research-spike`. | ⬜ | Parser still pending. |
| Bare preset defaults to `chain`. | ⬜ | Parser still pending. |
| Slot shorthand is numeric: `1..6` maps to `slot-1..slot-6`. | ✅ | Parsed in command layer now. |
| One-slot deploy with undefined Role prompts user to choose Role first. | ⬜ | UI flow still pending. |
| `scc-role-pick` exists only as menu/escape hatch and also resolves unresolved Slots. | ⬜ | Menu UI still pending. |
| `scc-substitute` is deleted. | ⬜ | Must be removed in code. |
| `scc-preset-apply` is deleted; deploy subsumes it. | ⬜ | Must be removed in code. |
| `scc-launch` is deleted; deploy subsumes it. | ⬜ | Must be removed in code. |
| `scc-assign` and `scc-assign-pick` are deleted; Role selection moves to picker/menu flow. | ⬜ | Must be removed in code. |
| `scc-assignment-scope`, `scc-assignment-scope-set`, `scc-reset`, and `scc-event` are deleted. | ⬜ | Must be removed in code. |
| `scc-preset-preview-clear` and `scc-log-path` are hidden utility/debug only. | ⬜ | Still present in code. |
| Final deploy review stays inline in Control Centre. | ⬜ | UI not built yet. |
| Confirm is navigable by arrow keys + Enter. | ⬜ | UI not built yet. |
| Final review shows only preset + mode, Slot map, and target branch. | ⬜ | UI not built yet. |
| `<parallel plan>` is a popup screen, not part of final review. | ⬜ | UI not built yet. |
| `<parallel plan>` shows all 6 Slots for parallel deploy, including read-only and mutating entries. | ⬜ | UI not built yet. |
| Parallel mode is fixed to 6 Slots for now. | ⬜ | UI / runtime not built yet. |
| Parallel mutating deploy uses per-Slot worktree/branch from orchestrator HEAD. | ⬜ | Branching/worktree isolation not built yet. |
| Target branch is asked every deploy. | ⬜ | UI flow not built yet. |
| Orchestrator session model is default; no session-wide allowlist/fallback prompt in normal deploy flow. | ⬜ | Model UX not refactored yet. |
| Chain mode uses top-right step number in Slot boxes, aligned to Slot identity. | ⬜ | UI not built yet. |
| Chain longer than 6 steps paginates: execute first 6, then prompt user to Continue chain. | ⬜ | Runtime/UI not built yet. |
| Per-Slot prompt edit popup is live prompt only; no diff/original display. | ⬜ | UI not built yet. |
| Per-Slot prompt edits are one-off overrides for current deploy/run, not preset mutation. | ⬜ | UI not built yet. |
| Top-level objective stays fixed; change it by restarting deploy with new prompt. | ⬜ | Deploy UI/parser not built yet. |
| Chain prompt synthesis is planner-assisted from objective + preset shape. | ⬜ | Prompt synthesis orchestration not built yet. |
| Parallel prompt synthesis is planner-assisted per Slot, with per-Slot edits before launch. | ⬜ | Prompt synthesis orchestration not built yet. |

## Implementation checklist

- [ ] Refactor command parser around `/scc-deploy` as sole entry.
- [ ] Wire `chain` / `parallel` mode prefix parsing.
- [ ] Wire bare preset → chain default.
- [ ] Wire single-slot deploy via `/scc-deploy 1`.
- [ ] Add Role picker fallback for undefined/unresolved Slot during deploy.
- [ ] Remove cull-list commands from command registry.
- [ ] Update command help / README to match cull list.
- [ ] Add deploy final review UI.
- [ ] Add `<parallel plan>` popup UI.
- [ ] Add chain pagination / Continue chain flow.
- [ ] Add per-Slot prompt edit popup.
- [ ] Add branch/worktree isolation UI for mutating parallel deploy.
- [ ] Add tests for parser, cull list, and deploy flow.

## Scope / constraints
- Do not reintroduce session-wide model allowlist/fallback prompt UX in normal deploy flow.
- Keep command surface small; `/scc-deploy` owns deploy + single-slot launch.
- Keep parallel fixed at 6 Slots for now.
- Keep chain overflow paging; do not block deploy just because chain exceeds 6 steps.
- No source code edits have been made in this handoff pass.

## Handoff context
Repo now has docs and glossary aligned to this design. Next agent should implement from `docs/command-reference.md` + this checklist, then prune code paths and UI to match the cull list. Biggest remaining work is command parsing, deploy UI, and runtime orchestration for chain/parallel.
