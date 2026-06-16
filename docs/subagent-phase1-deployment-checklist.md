## Phase 1 Deployment Readiness Checklist (final, contract-compliant)

### Automation snapshot (quick run)
- Command: `npm run check:phase1`
- Output artifact: `docs/phase1-evidence.md`
- Purpose: auto-verify code/test evidence for checklist items that are machine-checkable.
- Manual gates still required for operator approvals and live pilot decisions.
- Current operator policy override (session): mutating-tool warning+confirm once per Slot per session; no hard per-cycle writer gate.

### 1) Scope lock (must hold)
- [ ] Core deliverable now: Pi TUI extension with fixed 6-Slot grid (3x2), stable Slot IDs `slot-1..slot-6`.
- [ ] Phase 1 scope only: monitor + launch.
- [ ] No Phase 2 controls in Phase 1: no user interrupt/resume/retry actions.
- [ ] Domain language only: Slot, Assignment, Run, Run ID, Team Preset, Placeholder.
- [ ] Orchestration lock: single writer Assignment; parallel pre-write read/review/validation Runs; human gate before writer Run.
- [ ] Optional external ops panel treated separate add-on; cannot replace/defer core 6-Slot delivery.

### 2) Assumptions (validate early)
- [ ] Assignment definitions resolvable in approved scope (`project` / `user` / `both`).
- [ ] Launch supports `context: fork` from orchestrator snapshot.
- [ ] Event stream includes timestamp + Run ID for timeline ordering proof.
- [ ] Canonical Slot state enum implemented: Empty, Assigned Idle, Unresolved, Running, Finished, Failed, Interrupting, Interrupt Timeout.

### 3) Risks (track)
- [ ] Assignment/provider mismatch causes Unresolved Slots.
- [ ] Missing writer gate allows unapproved writer Run.
- [ ] Busy Slot override timeout mishandled, unsafe auto-start or assignment drift.
- [ ] Prompt override warning/confirm bypassed.
- [ ] Tile contract drift (header, lifecycle badge, tool counter, blocked badge, event line tags, context% policy).
- [ ] Non-canonical state labels used in rubric/metrics.

### 4) Human decision gates (approval required)
- [ ] Gate A: Assignment scope policy approved (`project` / `user` / `both`).
- [ ] Gate B: model/provider allowlist approved.
- [ ] Gate C: mutating-tool warning policy approved (warn+confirm once per Slot per session).
- [ ] Gate D: pilot duration + thresholds approved for optional external ops panel.
- [ ] Gate E: no-scope-creep rule approved (Phase 2 controls deferred).

### 5) Ordered execution tasks
1. [ ] Validate contract against `CONTEXT.md` + `AGENTS.md`.
2. [ ] Validate Assignment metadata/availability in approved scope.
3. [ ] Validate core grid: 3x2, stable Slot IDs, Placeholder behavior for Empty/Assigned Idle.
4. [ ] Validate Slot header contract:
   - [ ] Assignment name shown at top of each Slot.
   - [ ] Lifecycle badge shown near Slot header.
   - [ ] Tool micro-counter shown as `tools: completed/started`.
   - [ ] Blocked tool-call badge/counter shown when blocked calls exist.
5. [ ] Validate tile event line policy:
   - [ ] 1-line preview only.
   - [ ] Relative timestamp prefix (`+12s`, `+3m`, `+1h`) from run start.
   - [ ] Allowed tags only: `[assistant]`, `[tool:<name>]`, `[state]`, `[system]`.
   - [ ] Thinking stream suppressed.
6. [ ] Validate orchestration cycle:
   - [ ] planner Run.
   - [ ] parallel pre-write read/review/validation Runs.
   - [ ] evidence aggregate.
   - [ ] human gate.
   - [ ] writer Run only after approval.
7. [ ] Validate Busy Slot launch policy (`Override|Wait`):
   - [ ] Wait: abort new launch, keep current Running Run.
   - [ ] Override: `Running -> Interrupting -> ...`; on timeout `Interrupt Timeout`; no auto-start replacement.
8. [ ] Validate Busy Slot assignment-change policy (`Override|Wait`):
   - [ ] Wait: keep current Assignment + Run unchanged.
   - [ ] Override: interrupt current Run first, then apply new Assignment.
   - [ ] Timeout: keep old Assignment until timeout resolved.
9. [ ] Validate prompt override conflict UX:
   - [ ] inline warning badge near launch action.
   - [ ] blocking one-time confirm.
   - [ ] deny blocks launch; approve permits launch.
10. [ ] Validate context % policy:
   - [ ] Phase 1 hides context % until reliable per-Run metric exists.
   - [ ] no session-level context % shown per Slot.
11. [ ] Run pilot (7 days), collect metrics for optional external ops panel rubric.
12. [ ] Final GO/NO-GO decision using Sections 6–7 evidence.

### 6) Verification evidence (required)

#### 6.1 Assignment scope evidence (conditional by Gate A)
- [ ] If `project`: `find .pi/agents -type f -name "*.md"`
- [ ] If `project`: `grep -R "name:\\|package:\\|tools:\\|systemPromptMode:" .pi/agents`
- [ ] If `user`: `find ~/.pi/agent/agents -type f -name "*.md"`
- [ ] If `user`: `grep -R "name:\\|package:\\|tools:\\|systemPromptMode:" ~/.pi/agent/agents`
- [ ] If `both`: run all four commands.

#### 6.2 Canonical state + grid contract
- [ ] `grep -n "Slot State Model" CONTEXT.md`
- [ ] `grep -R "slot-1\\|slot-6\\|3x2\\|Placeholder\\|Unresolved\\|Interrupt Timeout" CONTEXT.md docs`
- [ ] Evidence table maps each canonical state to expected visual behavior.

#### 6.3 Header/tool/status contract
- [ ] `grep -R "tools: .*\\/.*\\|blocked\\|lifecycle badge\\|Assignment name" CONTEXT.md docs .pi/extensions`
- [ ] UI/test evidence shows Assignment name at top, lifecycle badge near header, tool counter, blocked badge/counter.

#### 6.4 Tile event line contract
- [ ] `grep -R "\\[assistant\\]\\|\\[tool:\\|\\[state\\]\\|\\[system\\]\\|\\+0s\\|thinking" CONTEXT.md docs .pi/extensions`
- [ ] Evidence confirms 1-line preview, relative timestamp prefix, no thinking stream display.

#### 6.5 Parallel pre-write + mutating-warning proof (timeline-grade)
- [ ] Export ordered timeline by timestamp + Run ID + Assignment + state.
- [ ] `jq -r 'select(.run_id!=null) | [.timestamp,.run_id,.assignment,.event,.state] | @tsv' <session.jsonl> | sort`
- [ ] Evidence row proves at least two pre-write Runs overlap before mutating Run start (if using planner/reviewer/validator pattern).
- [ ] Evidence row proves first mutating launch per Slot shows warning+confirm.
- [ ] Evidence row proves repeat mutating launch on same Slot in same session skips repeated warning.

#### 6.6 `context: fork` provenance proof
- [ ] `grep -R "\"context\"\\s*:\\s*\"fork\"" ~/.pi/agent/sessions --line-number`
- [ ] `grep -R "source.*run\\|parent.*run\\|orchestrator" ~/.pi/agent/sessions --line-number`
- [ ] Evidence links pre-write + writer Runs to orchestrator source Run ID.

#### 6.7 Busy Slot launch policy proof
- [ ] `grep -R "Override\\|Wait\\|Interrupting\\|Interrupt Timeout" <ui_logs_or_tests_path>`
- [ ] Wait path evidence: no new Run ID; current Run continues.
- [ ] Override success evidence: interrupt completes, replacement launch allowed only after stop confirmation.
- [ ] Override timeout evidence: `Interrupt Timeout`; replacement Run not auto-started.

#### 6.8 Busy Slot assignment-change policy proof
- [ ] `grep -R "assignment change\\|Override\\|Wait\\|Interrupt Timeout" <ui_logs_or_tests_path>`
- [ ] Wait path evidence: Assignment + Run unchanged.
- [ ] Override success evidence: new Assignment applied only after interrupt completion.
- [ ] Timeout evidence: old Assignment retained until timeout resolved.

#### 6.9 Prompt override warning proof
- [ ] `grep -R "prompt override\\|warning\\|confirm" CONTEXT.md docs .pi/extensions <test_path>`
- [ ] Evidence shows badge + blocking confirm + deny/approve behavior.

#### 6.10 Phase 1 exclusion + context% policy proof
- [ ] `grep -R "interrupt\\|resume\\|retry\\|context %" .pi/extensions <test_path>`
- [ ] Evidence confirms no user interrupt/resume/retry bindings in Phase 1.
- [ ] Evidence confirms context % hidden until reliable per-Run metric exists.

### 7) Optional external ops panel rubric (post-pilot only; not core-grid gate)

#### 7.1 Hard triggers (any one true => GO)
- [ ] Avg async Runs/day `> 20`.
- [ ] Multi-person handoffs `>= 5/week`.
- [ ] Compliance/audit trace required.
- [ ] `(Unresolved + Failed + Interrupt Timeout) / total Runs >= 10%`.
- [ ] Blocked tool-call rate / total Runs `>= 10%` (metric, not Slot state).

#### 7.2 Score triggers (if no hard trigger)
- [ ] Failure-state rate (`Unresolved+Failed+Interrupt Timeout`): `<5%=0`, `5–9.9%=1`, `>=10%=2`.
- [ ] Rework from Assignment ownership confusion: `<10%=0`, `10–19.9%=1`, `>=20%=2`.
- [ ] Median human-gate wait: `<10m=0`, `10–30m=1`, `>30m=2`.
- [ ] Evidence retrieval time per Run: `<2m=0`, `2–5m=1`, `>5m=2`.
- [ ] Total score `>=5 => GO`; `<5 => NO-GO`.

### 8) Final deployment decision
- [ ] Phase 1 GO only when Sections 1–6 fully checked with attached evidence artifacts.
- [ ] Any unchecked gate/evidence item => NO-GO.
- [ ] Section 7 outcome cannot defer/replace core 6-Slot Phase 1 delivery.
