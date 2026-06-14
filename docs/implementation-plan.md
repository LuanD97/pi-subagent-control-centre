# Subagent Control Centre — Implementation Plan

Date: 2026-06-14
Status: Subagent-chain ready

## Goal
Build Pi TUI extension with 6-slot dashboard (3x2 default) for subagent monitoring and launch.

## Live Milestone Tracker

| Milestone | Status | Done Date | Commit |
|---|---|---|---|
| M0 — Domain docs + ADR baseline | [x] | 2026-06-14 | fdcddd8 |
| M1 — Extension skeleton + slot state engine | [x] | 2026-06-14 | 5d093aa |
| M2 — Dashboard widget (below editor) | [x] | 2026-06-14 | 5d093aa |
| M3 — Launch flow (Phase 1 interaction) | [x] | 2026-06-14 | 5d093aa |
| M4 — Team presets + assignment UX | [x] | 2026-06-14 | 4297b04 |
| M5 — Integration + hardening | [x] | 2026-06-14 | cc863f6 |

> Rule: when milestone done, tick checkbox + fill date + commit in table above.

## Scope Anchors (from CONTEXT/ADRs)
- Slot model: stable IDs `slot-1..n`
- Phase 1: monitor + launch only
- Phase 2: interrupt/resume/retry and deeper controls
- Active visual: red border
- Inactive visual: gray
- Tile stream: 1 line only, tagged, compact relative time (`+12s`)
- Thinking stream suppressed
- Busy-slot actions: `Override | Wait`
- Presets in 2 scopes:
  - `.pi/presets/subagent-teams.json`
  - `~/.pi/agent/presets/subagent-teams.json`

## Subagent Chain Deployment Plan (Use Now)

Yes — plan can execute now with subagent chain.

### Standard Chain Per Milestone
1. **Scout**: read `CONTEXT.md`, relevant ADRs, current code.
2. **Planner**: produce milestone-specific task breakdown and risk list.
3. **Worker**: implement milestone scope only.
4. **Reviewer**: run checks, inspect diffs, list issues.
5. **Worker (repair pass)**: fix reviewer findings.
6. **Closer**: update this file milestone checkbox/table row.

### Execution Guardrails
- Single-writer rule for implementation steps.
- Reviewer must run validation commands before close.
- Closer must update live tracker row before commit.

### Chain Prompt Template (copy/adapt)
```
Implement milestone <Mx> from docs/implementation-plan.md.
Read CONTEXT.md and docs/adr/*.md first.
Scope strictly to <Mx> deliverables + exit criteria.
After validation passes, update docs/implementation-plan.md:
- tick <Mx>
- fill Done Date and Commit in Live Milestone Tracker.
```

---

## [x] Milestone M1 — Extension Skeleton + Slot State Engine

### Deliverables
- Extension entry in `.pi/extensions/subagent-control-centre.ts` (or user global extension path for initial dev)
- In-memory slot registry with canonical states:
  - `empty | assigned_idle | unresolved | running | finished | failed | interrupting | interrupt_timeout`
- Stable slot IDs (`slot-1..slot-6`) and render-position mapping

### Tasks
- [x] Create extension factory and register startup hooks.
- [x] Build slot state types/interfaces.
- [x] Build reducer/update functions for slot lifecycle transitions.
- [x] Add per-slot run retention (active + last snapshot).
- [x] Wire footer/status diagnostics for quick debugging.

### Exit Criteria
- [x] Extension loads without errors.
- [x] Slot state transitions testable via mocked events (`/scc-event ...`).

---

## [x] Milestone M2 — Dashboard Widget (Below Editor)

### Deliverables
- `ctx.ui.setWidget("subagent-grid", ..., { placement: "belowEditor" })`
- 3x2 grid rendering with header + badge + stream line
- Visual rules:
  - running => red border
  - inactive/empty => gray
  - unresolved badge => `UNRESOLVED`

### Tile Layout Spec
- Header:
  - agent name
  - status badge symbol+text (ex: `● RUNNING`, `○ IDLE`, `! TIMEOUT`)
  - tool counter `tools: completed/started`
  - blocked counter when >0 (`blocked:N`)
- Body:
  - single line event preview
  - format: `+12s [tag] message`

### Event Feed Rules
- Allowed tags: `[assistant]`, `[tool:<name>]`, `[state]`, `[system]`
- Suppress `[thinking]`
- On run start emit synthetic: `+0s [state] running`

### Tasks
- [x] Build grid renderer and width-safe truncation.
- [x] Add tile header badge/counters.
- [x] Add single-line event formatter.
- [x] Add active/inactive border color logic.

### Exit Criteria
- [x] Widget stable during frequent updates.
- [x] No line exceeds render width.

---

## [x] Milestone M3 — Launch Flow (Phase 1 Interaction)

### Deliverables
- Launch action per assigned slot
- Launch uses forked context from orchestrator conversation
- Orchestrator run prompt input support
- Prompt conflict handling:
  - orchestrator prompt wins per run
  - inline override warning badge
  - blocking one-time confirm per launch

### Busy Slot Rules
- On busy launch: popup `Override | Wait`
- `Wait` => cancel new launch
- `Override` => interrupt current run, enter `interrupting`
- If stop not confirmed before timeout => `interrupt_timeout`, no auto-start

### Tasks
- [x] Implement launch action and prompt capture (`/scc-launch`).
- [x] Dispatch subagent with forked context via subprocess `--fork <session>` launch.
- [x] Add override conflict warning + confirm.
- [x] Add busy-slot override/wait flow and timeout handling.

### Exit Criteria
- [x] Can launch assigned idle slot.
- [x] Busy slot prompts and transitions behave per policy.

---

## [x] Milestone M4 — Team Presets + Assignment UX

### Deliverables
- Load/merge presets from project + user files
- Picker shows scope labels and collision-safe names
- Preview default: slot->agent names only
- Optional expand mode hook ready for future metadata
- Manual per-slot assignment picker:
  - list order project first, then user/global

### Missing Agent Handling
- Preset apply partially succeeds
- Missing reference => slot `unresolved` + `UNRESOLVED`
- Offer substitute-agent selection
- Block launch while unresolved

### Apply Policy
- Preset apply clears unmatched slots (full replacement)

### Tasks
- [x] Implement preset file loaders (project + user).
- [x] Implement collision-safe picker labels.
- [x] Implement names-only preview + expand hook.
- [x] Implement unresolved/substitute flow.
- [x] Implement unmatched clear behavior.

### Exit Criteria
- [x] Apply preset deterministically. _(fixed-order `buildPresetApplyPlan` + live preset apply validation)_
- [x] Missing agents recoverable via substitute picker. _(live unresolved/substitute flow validated)_

---

## [x] Milestone M5 — Integration + Hardening

### Deliverables
- Structured logging hooks for slot/run events
- Basic tests (unit for reducer/policies; smoke for rendering)
- Performance pass for rapid event churn

### Recommended Test Matrix
1. Empty grid boot.
2. Assign + launch single slot.
3. Busy launch => Wait.
4. Busy launch => Override success.
5. Busy launch => Override timeout.
6. Preset collision display.
7. Preset missing agent => unresolved + substitute.
8. Tool counter correctness (`completed/started`, blocked).
9. Line formatting and width truncation.

### Tasks
- [x] Add event logging hooks. _(`SlotEventLogger` JSONL sink + `/scc-log-path` command)_
- [x] Add unit tests for state/policy reducers. _(state reducer tests added in `tests/state.reducer.test.mjs`)_
- [x] Add widget smoke tests. _(`tests/widget.smoke.test.mjs`)_
- [x] Run performance churn test and optimize hot paths. _(`tests/perf.churn.test.mjs`; reducer no-op guards + narrow fallback truncation fix)_
- [x] Final doc sync (`CONTEXT.md`, ADR refs, this plan tracker).

### Exit Criteria
- [x] Core policies pass tests.
- [x] Widget remains responsive under concurrent slot updates.

---

## Suggested File/Module Layout

- `.pi/extensions/subagent-control-centre.ts` (entry)
- `.pi/extensions/subagent-control-centre/`
  - `state.ts` (types, reducer)
  - `events.ts` (mapping runtime events -> slot updates)
  - `widget.ts` (grid rendering)
  - `agents.ts` (Assignment discovery + resolution)
  - `launch.ts` (launch + busy + prompt conflict flow)
  - `presets.ts` (load/save/merge/apply)
  - `assignments.ts` (manual assignment picker)
  - `format.ts` (badge/time/line formatting)

## Delivery Order (Practical)
1. M1 + M2 first (visual monitor foundation)
2. M3 launch flow
3. M4 presets/assignment
4. M5 hardening/tests

## Notes for Next Build Agent
- Source of truth terms: `CONTEXT.md`
- Decision history: `docs/adr/0001..0020`
- Keep state enum and docs synchronized.
- Keep keyboard-first assumptions; no mouse dependency.
- Always update Live Milestone Tracker when milestone closes.
