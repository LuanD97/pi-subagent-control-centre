# Subagent Control Centre — Implementation Plan

Date: 2026-06-14
Status: Draft ready for build

## Goal
Build Pi TUI extension with 6-slot dashboard (3x2 default) for subagent monitoring and launch.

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

## Milestone M1 — Extension Skeleton + Slot State Engine

### Deliverables
- Extension entry in `.pi/extensions/subagent-control-centre.ts` (or user global extension path for initial dev)
- In-memory slot registry with canonical states:
  - `empty | assigned_idle | unresolved | running | finished | failed | interrupting | interrupt_timeout`
- Stable slot IDs (`slot-1..slot-6`) and render-position mapping

### Tasks
1. Create extension factory and register startup hooks.
2. Build slot state types/interfaces.
3. Build reducer/update functions for slot lifecycle transitions.
4. Add per-slot run retention (active + last snapshot).
5. Wire footer/status diagnostics for quick debugging.

### Exit Criteria
- Extension loads without errors.
- Slot state transitions testable via mocked events.

---

## Milestone M2 — Dashboard Widget (Below Editor)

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

### Exit Criteria
- Widget stable during frequent updates.
- No line exceeds render width.

---

## Milestone M3 — Launch Flow (Phase 1 Interaction)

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

### Exit Criteria
- Can launch assigned idle slot.
- Busy slot prompts and transitions behave per policy.

---

## Milestone M4 — Team Presets + Assignment UX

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

### Exit Criteria
- Apply preset deterministically.
- Missing agents recoverable via substitute picker.

---

## Milestone M5 — Integration + Hardening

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

### Exit Criteria
- Core policies pass tests.
- Widget remains responsive under concurrent slot updates.

---

## Suggested File/Module Layout

- `.pi/extensions/subagent-control-centre.ts` (entry)
- `.pi/extensions/subagent-control-centre/`
  - `state.ts` (types, reducer)
  - `events.ts` (mapping runtime events -> slot updates)
  - `widget.ts` (grid rendering)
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
