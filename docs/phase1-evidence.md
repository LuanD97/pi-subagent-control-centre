# Phase 1 Evidence Snapshot

Generated: 2026-06-16T11:47:03.750Z

Result: **13/13 checks passing**

## Automated Checks

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| PH1-STATE-ENUM | Canonical Slot states implemented | ✅ pass | `state.ts SlotLifecycleState union` |
| PH1-GRID-3x2 | Grid fixed 3x2 and stable Slot IDs slot-1..slot-6 | ✅ pass | `widget.ts GRID_COLS/GRID_ROWS + state.ts SLOT_IDS` |
| PH1-TILE-TAGS | Tile event line allows assistant/tool/state/system tags and suppresses thinking | ✅ pass | `widget.ts sanitizeEventPreview regex + state.ts normalizeEventLine` |
| PH1-RUN-START-LINE | Run start emits synthetic +0s [state] running | ✅ pass | `state.ts run_started reducer branch` |
| PH1-BUSY-OVERRIDE-WAIT | Busy Slot flows prompt Override|Wait for launch and assignment changes | ✅ pass | `launch.ts assignment/launch busy handlers` |
| PH1-INTERRUPT-TIMEOUT | Override timeout leaves interrupt_timeout and blocks replacement auto-start | ✅ pass | `launch.ts interruptRun + launchSlot timeout path` |
| PH1-UNRESOLVED-BLOCK | Unresolved Slot launch blocked | ✅ pass | `launch.ts launchSlot unresolved guard` |
| PH1-FORK-PROMPT-OVERRIDE | Fork context + prompt override warning paths implemented | ✅ pass | `launch.ts startRun fork + override confirm` |
| PH1-SCOPE-FILTER | Assignment scope controls available with project precedence | ✅ pass | `subagent-control-centre.ts commands + launch.ts scope state` |
| PH1-MODEL-POLICY | Model allowlist + fallback required before first Run | ✅ pass | `launch.ts ensureModelPolicy + resolveLaunchModel` |
| PH1-MUTATE-WARN-ONCE | Mutating tool risk warning+confirm shown once per Slot per session | ✅ pass | `launch.ts confirmMutatingRiskIfNeeded` |
| PH1-NO-PHASE2-CMDS | No explicit Phase 2 interrupt/resume/retry user commands registered | ✅ pass | `subagent-control-centre.ts command registry` |
| PH1-TESTS | Automated tests pass | ✅ pass | `node --test tests/perf.churn.test.mjs tests/policies.test.mjs tests/presets.test.mjs tests/state.reducer.test.mjs tests/widget.smoke.test.mjs` |

## Test Output (tail)

```text
ok 14 - no-op run_tools returns same registry reference
  ---
  duration_ms: 0.641554
  type: 'test'
  ...
# (node:10602) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: SubagentGridWidget renders 3x2 grid within width
ok 15 - SubagentGridWidget renders 3x2 grid within width
  ---
  duration_ms: 7.046226
  type: 'test'
  ...
# Subtest: SubagentGridWidget reflects running Slot data
ok 16 - SubagentGridWidget reflects running Slot data
  ---
  duration_ms: 3.142534
  type: 'test'
  ...
# Subtest: SubagentGridWidget uses narrow fallback when width too small
ok 17 - SubagentGridWidget uses narrow fallback when width too small
  ---
  duration_ms: 0.875105
  type: 'test'
  ...
# Subtest: SubagentGridWidget shows active preset and mode in banner
ok 18 - SubagentGridWidget shows active preset and mode in banner
  ---
  duration_ms: 3.085181
  type: 'test'
  ...
1..18
# tests 18
# suites 0
# pass 18
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 548.493469
```

## Manual Follow-ups

- [ ] Gate B model/provider allowlist contents require operator input at first launch.
- [ ] Gate C mutating-tool warning policy remains soft warning+confirm (operator workflow decision).
- [ ] Pilot duration and GO/NO-GO timing is manual by operator (per session decision).
- [ ] Live timeline overlap proof for real orchestrated Runs still requires runtime log capture.

## Related

- Checklist: `docs/subagent-phase1-deployment-checklist.md`
- Plan: `docs/implementation-plan.md`
