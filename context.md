# Code Context

## Files Retrieved
1. `subagent-planning.md` (lines 1-89) - source task. Shows target strategy, builtin/custom agent options, dashboard MVP criteria, and open questions.
2. `CONTEXT.md` (lines 1-110) - domain language and policy source of truth. Defines Slot/Assignment/Run/Team Preset/Placeholder, 3x2 grid, phase scope, launch rules, preset scopes, event tags, and retention rules.
3. `README.md` (lines 1-79) - user-facing extension surface. Lists install, slash commands, shipped presets, and preset files.
4. `package.json` (lines 1-24) - extension entrypoint and test scripts. Confirms Pi extension registration path and test runner.
5. `.pi/extensions/subagent-control-centre.ts` (lines 1-570) - command wiring, diagnostics, preset preview/apply, launch command, state updates, and startup/shutdown hooks.
6. `.pi/extensions/subagent-control-centre/launch.ts` (lines 1-872) - core launch controller: agent resolution, busy-slot policy, model policy, prompt override checks, forked context launch, subprocess wiring, and runtime event parsing.
7. `.pi/extensions/subagent-control-centre/agents.ts` (lines 1-205) - agent discovery/resolution across project/user/builtin scopes and picker label formatting.
8. `.pi/extensions/subagent-control-centre/presets.ts` (lines 1-447) - preset parsing/merging/preview/apply planning.
9. `.pi/extensions/subagent-control-centre/state.ts` (lines 1-315) - canonical Slot state machine and registry reducer.
10. `.pi/extensions/subagent-control-centre/widget.ts` (lines 1-225) - 3x2 dashboard renderer, tile formatting, narrow fallback, banner, and prompt override badge.
11. `.pi/extensions/subagent-control-centre/events.ts` (lines 1-223) - mock/runtime event schema and mapping to reducer actions.
12. `.pi/extensions/subagent-control-centre/logging.ts` (lines 1-97) - JSONL event logger path and record shape.
13. `.pi/extensions/subagent-control-centre/policies.ts` (lines 1-94) - assignment scope parsing, mutating-tool detection, model allowlist/remap policy.
14. `.pi/presets/subagent-teams.json` (lines 1-197) - shipped Team Presets (`feature-work`, `bugfix-triage`, `research-spike`, `smoke-check`).
15. `docs/scenario-presets.md` (lines 1-44) - preset format contract: mode, steps, waves, slots, banner label behavior.
16. `docs/implementation-plan.md` (lines 1-238) - milestone tracker + current scope/guardrails + module layout.
17. `docs/phase1-go-no-go.md` (lines 1-23) - deployment blockers and current policy gates.
18. `docs/subagent-phase1-deployment-checklist.md` (lines 1-150) - readiness criteria and evidence checklist.
19. `docs/adr/0018-phase-1-launch-scope.md` (lines 1-26) - Phase 1 launch-only decision.
20. `docs/adr/0019-launch-fork-context-and-prompt-override.md` (lines 1-28) - forked context + prompt precedence decision.
21. `docs/adr/0020-prompt-override-warning-ux.md` (lines 1-26) - inline badge + blocking confirm UX for prompt override.
22. `docs/adr/0021-scenario-preset-format.md` (lines 1-32) - chain/parallel Team Preset format decision.
23. `tests/state.reducer.test.mjs` (lines 1-167) - reducer behavior tests: lastRun retention, thinking suppression, no-op guards.
24. `tests/presets.test.mjs` (lines 1-54) - preset parse/preview tests for chain + parallel formats.
25. `tests/widget.smoke.test.mjs` (lines 1-103) - widget width/smoke tests, running state, narrow fallback, banner preset label.

## Key Code
- Canonical Slot model in `state.ts`:
  - `SlotLifecycleState = "empty" | "assigned_idle" | "unresolved" | "running" | "finished" | "failed" | "interrupting" | "interrupt_timeout"` (`state.ts:14-22`)
  - `RunSnapshot` holds `runId`, `assignment`, `state`, timestamps, last event line, error, tool counters, `promptOverridden` (`state.ts:24-36`)
  - `reduceSlotRegistry()` is source of truth for transitions (`state.ts:110-277`)
    - `run_started` sets `lastEventLine` to synthetic `+0s [state] running` (`state.ts:159-179`)
    - `run_event_line` drops `[thinking]` lines (`state.ts:105-108`, `state.ts:183-197`)
    - `run_state` moves completed/failed runs into `lastRun` and clears `activeRun` (`state.ts:228-264`)
  - `summarizeStates()` feeds status diagnostics (`state.ts:288-305`)

- Widget render path in `widget.ts`:
  - `statusBadge()` and `borderColorToken()` map Slot state to compact visuals (`widget.ts:23-59`)
  - `sanitizeEventPreview()` enforces 1-line tagged feed and suppresses thinking (`widget.ts:61-74`)
  - `slotToolsSummary()` renders `completed/started` plus blocked count (`widget.ts:85-91`)
  - `makeTile()` builds header = assignment + lifecycle badge + prompt override badge (`widget.ts:93-113`)
  - `SubagentGridWidget.render()` uses 3x2 layout, narrow fallback, and banner with active preset label (`widget.ts:149-225`)

- Launch flow in `launch.ts`:
  - `LaunchController` owns active runs per Slot and busy-slot coordination (`launch.ts:196-205`)
  - Assignment resolution uses discovered agents in current scope (`launch.ts:215-289`)
  - Busy Slot assignment change and launch both show `Override | Wait`; `Wait` cancels, `Override` interrupts then continues or times out (`launch.ts:313-347`, `launch.ts:446-474`, `launch.ts:483-517`)
  - Model policy is requested once per session and can block launch until allowlist + fallback exist (`launch.ts:349-386`, `launch.ts:538-545`)
  - Mutating-tool warning is one-time per Slot per session (`launch.ts:388-416`)
  - Prompt conflict detection triggers blocking confirm, and orchestrator prompt wins for that Run (`launch.ts:558-575`)
  - Forked-context launch path validates session file, warns if fork unavailable, then spawns `pi` with `--fork` or `--no-session` plus model/tools and temporary system prompt (`launch.ts:577-688`)
  - Runtime JSON stream is parsed into assistant/tool/system event lines and tool counters (`launch.ts:719-790`)
  - Process close/error updates final Slot state and log line (`launch.ts:803-868`)

- Agent discovery in `agents.ts`:
  - Custom `.md` agents discovered recursively from project `.pi/agents`, user `~/.pi/agent/agents` / `~/.pi/agents`, plus builtin `pi-subagents` pack if present (`agents.ts:24-91`, `agents.ts:99-176`)
  - Merge precedence: project first, then user, then builtin (`agents.ts:108-132`, `agents.ts:162-176`)
  - Picker label format: `runtimeName [source]` (`agents.ts:183-205`)

- Preset handling in `presets.ts`:
  - `TeamPreset` supports `mode`, `steps`, `waves`, `slots`, `description`, source, and storage path (`presets.ts:38-47`)
  - Parser accepts root object, `presets[]`, or map of named presets (`presets.ts:228-290`)
  - Project preset file is `.pi/presets/subagent-teams.json`; user preset file is `~/.pi/agent/presets/subagent-teams.json` (`presets.ts:65-97`, `presets.ts:305-312`)
  - `presetPickerLabel()` includes mode + source (`presets.ts:319-321`)
  - `namesOnlyPreview()` and `expandedPreview()` show slot map plus optional steps/waves metadata (`presets.ts:358-429`)
  - `buildPresetApplyPlan()` performs full-replacement apply across all 6 Slots (`presets.ts:431-447`)

- Runtime event bridge in `events.ts` and logging in `logging.ts`:
  - `mapRuntimeEventToAction()` converts runtime event shape to reducer actions (`events.ts:38-140`)
  - `parseMockRuntimeEvent()` validates `/scc-event` payloads, including allowed run states and tool counter requirement (`events.ts:150-223`)
  - `SlotEventLogger` writes `.pi/logs/subagent-control-centre.events.jsonl` (`logging.ts:27-97`)

## Architecture
- `subagent-control-centre.ts` is command router + session lifecycle.
- `LaunchController` is action owner for assignment/launch/busy-slot logic. It calls `reduceSlotRegistry()` through injected `applyAction()` so state updates stay centralized.
- `SlotRegistry` is single source of truth for UI state. Widget renders only from registry snapshot; logger mirrors every action to JSONL.
- Agent discovery and preset discovery are separate layers:
  - agents: project/user/builtin `.md` definitions + scope filtering
  - presets: JSON file(s) with slot map + chain/parallel shape
- Preset apply path is: discover presets -> confirm -> build apply plan -> assign/clear slots -> resolve unresolved slots via substitute picker -> mark active preset for banner.
- Launch path is: validate slot assignment -> model policy -> mutating-tool confirm -> prompt override confirm -> forked context/session validation -> spawn child `pi` run -> parse JSON stream -> update Slot registry and event log.
- UI is intentionally Phase-1 scoped: monitor + launch, 3x2 grid, running border red, inactive gray, 1-line stream preview, compact status badges, no interrupt/resume/retry controls exposed in the extension UI.

## Start Here
Open `.pi/extensions/subagent-control-centre.ts` first. It shows how commands wire into `LaunchController`, `presets.ts`, `state.ts`, and the widget; from there jump to `launch.ts` for run behavior and `presets.ts` for Team Preset flow.

## Likely Touchpoints
- `.pi/extensions/subagent-control-centre.ts` - command wiring, UI messages, preset/apply flow.
- `.pi/extensions/subagent-control-centre/launch.ts` - any change to launch policy, busy-slot behavior, prompt conflict UX, model policy, or subprocess args.
- `.pi/extensions/subagent-control-centre/presets.ts` - any new preset format, preview, or apply policy.
- `.pi/extensions/subagent-control-centre/state.ts` - any state model or reducer change.
- `.pi/extensions/subagent-control-centre/widget.ts` - any dashboard visual change.
- `.pi/extensions/subagent-control-centre/agents.ts` - any discovery/scope/label behavior.
- `tests/*.test.mjs` - add coverage for reducer, preset parsing, widget render, and any launch/policy logic.
- `docs/implementation-plan.md`, `CONTEXT.md`, and ADRs 0018-0021 - keep product terms and scope aligned.
- `.pi/presets/subagent-teams.json` - current shipped scenario presets; likely update if preset strategy changes.

## Open Questions for User
1. Want strategy centered on existing control-centre extension, or also author new custom agents/chains in `.pi/agents`?
2. Keep preset scope `both` by default, or narrow to `project` only for this repo?
3. For Phase 1 work, do you want only launch/monitor polish, or also agent-team authoring for better default roles?
4. Need any human approval gate beyond current mutating-tool + prompt-override confirms before writer runs?
5. Which model/provider constraints must custom agents obey?

## Supervisor coordination
No supervisor decision needed for this scout pass.
