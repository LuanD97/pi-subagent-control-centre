# Subagent Control Centre — Scenario Presets Handoff

## Key Metrics

| Metric | Value |
|---|---:|
| Decisions locked | 10+ |
| Files changed | 20+ |
| Open next-steps | 4 |
| Total tokens | see `~/.pi/agent/sessions/` |

## Summary
Built scenario-preset support for this extension: core roles now come from upstream `pi-subagents`, repo-shipped custom extra is only `prototyper`, and preset data now supports `chain`/`parallel` scenario shapes. Updated banner/status to surface active preset + mode, refreshed README/CONTEXT/ADR docs, and added tests/evidence automation for Phase 1.

## Key Decisions

| Decision | Rationale |
|---|---|
| Core roles use upstream `pi-subagents` builtin names | Keep roster simple; avoid copying upstream role logic into repo. |
| Repo ships only `prototyper` as custom extra | Adds prototyping power without bloating default roster. |
| Scenario presets use `mode`, `steps`, `waves`, `slots` | Chain and parallel need distinct shape; one slot map is not enough. |
| Feature work preset uses chain with soft review pause | Best fit for prototype-first build flow. |
| Bugfix triage preset uses chain | Diagnose → fix → review → validate is linear. |
| Research spike preset uses parallel | Best fit for concurrent exploration. |
| Banner shows `preset:<name> | mode:<chain|parallel>` | Clean top-line status without overloading grid. |
| Assignment scope stays `both` with project precedence | Flexibility for custom agents, predictable collision handling. |
| Model policy requires allowlist + fallback on first launch | No allowlist => block runs; avoids silent model drift. |
| Mutating-tool warning is per Slot per session | Safer than hard gate, less repetitive than per-launch nagging. |

## Files Changed

| File | What changed and why |
|---|---|
| `.pi/extensions/subagent-control-centre.ts` | Session startup install prompt, preset/banner state hookup, assignment-scope status. |
| `.pi/extensions/subagent-control-centre/agents.ts` | Builtin-agent discovery support + project/user/builtin precedence. |
| `.pi/extensions/subagent-control-centre/launch.ts` | Scope-aware discovery, model policy gating, mutating-tool warning, builtin fallback. |
| `.pi/extensions/subagent-control-centre/presets.ts` | New preset schema/parser for `chain` + `parallel` + waves/steps. |
| `.pi/extensions/subagent-control-centre/widget.ts` | Banner now surfaces active preset + mode. |
| `.pi/extensions/subagent-control-centre/policies.ts` | Shared policy helpers for scope/model/mutating-tool rules. |
| `.pi/agents/prototyper.md` | Custom prototype agent, repo-shipped extra. |
| `.pi/presets/subagent-teams.json` | Replaced legacy slot maps with scenario presets. |
| `CONTEXT.md` | Domain language updated for scenario presets and execution modes. |
| `README.md` | User instructions, scenario preset docs, install/use guidance. |
| `docs/scenario-presets.md` | New preset-format spec. |
| `docs/adr/0021-scenario-preset-format.md` | ADR for chain/parallel preset shape. |
| `docs/subagent-phase1-deployment-checklist.md` | Automation snapshot + updated manual-gate language. |
| `docs/phase1-evidence.md` | Generated evidence snapshot, currently passing 13/13 checks. |
| `docs/phase1-go-no-go.md` | Manual GO/NO-GO sheet. |
| `tests/policies.test.mjs` | New policy tests. |
| `tests/presets.test.mjs` | New scenario preset parser/preview tests. |
| `tests/state.reducer.test.mjs` | Updated to builtin-style names. |
| `tests/widget.smoke.test.mjs` | Updated to builtin-style names and banner preset-mode assertion. |
| `tests/perf.churn.test.mjs` | Updated to builtin-style names. |

## Next Steps

- [ ] Decide whether to keep current preset names as final or rename for a cleaner scenario vocabulary.
- [ ] Wire actual chain/parallel runtime execution, not just data model + UI banner.
- [ ] Add UX for preset apply showing mode/steps/waves more explicitly if needed.
- [ ] Commit current state once you say go.

## Handoff Context
Current repo works with Phase 1 evidence passing and scenario preset data model in place. Next agent should read `docs/scenario-presets.md`, `docs/adr/0021-scenario-preset-format.md`, `README.md`, and `.pi/extensions/subagent-control-centre/presets.ts` first, then decide whether to implement runtime chain/parallel orchestration or refine preset vocabulary.
