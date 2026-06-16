# Subagent Control Centre (Pi TUI Extension)

Keyboard-first 6-Slot dashboard for launching and monitoring subagent Runs inside Pi.

## Phase 1 scope
- Fixed grid: 3x2 (`slot-1..slot-6`)
- Monitor + launch only
- No user interrupt/resume/retry commands (Phase 2)

## Domain terms
- **Slot**: stable tile identity (`slot-1..slot-6`)
- **Assignment**: agent definition bound to Slot
- **Run**: one execution instance for Slot Assignment
- **Run ID**: unique identifier for one Run
- **Team Preset**: saved Slot->Assignment bundle
- **Placeholder**: gray tile when Slot inactive/unassigned

## Requirements
- Pi runtime with extension loading
- Upstream builtin roles from `pi-subagents` for core Assignments:
  - `planner`, `worker`, `reviewer`, `researcher`, `context-builder`, `validator`, `oracle`
- Optional repo-shipped custom agents in project scope:
  - `.pi/agents/**/*.md`
- Optional personal agents in user scope:
  - `~/.pi/agent/agents/**/*.md`
- Presets file (project): `.pi/presets/subagent-teams.json`

## Install / load
This repo is a Pi package. Extension entry is:

- `./.pi/extensions/subagent-control-centre.ts`

In `package.json`:

- `pi.extensions = ["./.pi/extensions/subagent-control-centre.ts"]`

## Quick start
1. Start Pi session in repo.
2. Check dashboard state:
   - `/scc-state`
3. Set Assignment discovery scope (default `both`):
   - `/scc-assignment-scope-set both`
4. Assign agent to Slot:
   - `/scc-assign slot-1 planner`
   - or `/scc-assign-pick slot-1`
5. Apply a scenario preset if you want a full team shape:
   - `/scc-preset-apply feature-work`
6. Launch:
   - `/scc-launch slot-1 Plan next refactor steps`
7. On first launch in session, configure model policy when prompted:
   - allowlist (required)
   - fallback model (must be in allowlist)

If no allowlist provided, Runs are blocked.

## Commands
- `/scc-state` — refresh diagnostics + grid
- `/scc-slot <slot-id>` — show Slot detail snapshot
- `/scc-reset` — reset registry to empty 6 Slots
- `/scc-log-path` — show JSONL log file path
- `/scc-assign <slot-id> <assignment>` — set Assignment
- `/scc-assign-pick <slot-id>` — picker Assignment
- `/scc-substitute <slot-id>` — resolve UNRESOLVED Slot
- `/scc-launch <slot-id> [prompt]` — launch Run
- `/scc-preset-list` — list Team Presets
- `/scc-preset-preview [name] [--expand]` — preview preset
- `/scc-preset-apply [name]` — apply preset (full replacement)
- `/scc-preset-preview-clear` — clear preview widget
- `/scc-assignment-scope` — show active Assignment scope
- `/scc-assignment-scope-set <project|user|both>` — runtime scope filter
- `/scc-event <json>` — inject mock runtime event for testing

## Key policies

### Assignment scope
- Default: `both`
- Filterable at runtime: `project|user|both`
- Applies to repo/user custom agents
- Upstream builtin roles from `pi-subagents` stay available when installed
- Collision precedence: project Assignment wins
- Not persisted across sessions

### Busy Slot policy
If launching/changing Assignment on running Slot:
- prompt: `Override` or `Wait`
- `Wait` cancels new action
- `Override` interrupts current Run first
- timeout => `interrupt_timeout`, replacement Run not auto-started

### Prompt override policy
If launch prompt conflicts with Assignment base prompt:
- show warning
- require confirm
- launch prompt wins for that Run

### Mutating tool warning policy
If Assignment tools include mutating-capable tools (`edit`, `write`, `bash`):
- warning + confirm shown before launch
- once confirmed for Slot, warning suppressed for that Slot for rest of session

### Context policy
- Launch uses forked context when source session file valid
- If fork unavailable, user is asked whether to proceed without fork

## Team Presets
Preset spec:
- `docs/scenario-presets.md`

Project preset file:
- `.pi/presets/subagent-teams.json`

User-global preset file (also supported):
- `~/.pi/agent/presets/subagent-teams.json`

Builtin core Assignments come from `pi-subagents` and do not live in this repo.

Repo-shipped custom agent files:
- `.pi/agents/prototyper.md`

Current scenario presets:
- `feature-work` — `chain`
- `bugfix-triage` — `chain`
- `research-spike` — `parallel`
- `smoke-check` — utility preset

Preset format:
- `mode`: `chain` or `parallel`
- `steps`: ordered chain plan with optional `pause: true`
- `waves`: explicit parallel wave plan
- `slots`: visible 6-Slot dashboard assignment map

Preset apply policy:
- full replacement (unmatched Slots are cleared)
- missing Assignment => Slot becomes `UNRESOLVED`

## Testing and evidence
- Run tests:
  - `npm test`
- Generate Phase 1 evidence snapshot:
  - `npm run check:phase1`
- Outputs:
  - `docs/phase1-evidence.md`
  - `docs/phase1-go-no-go.md`

## Troubleshooting
- No Assignments in picker:
  - confirm scope via `/scc-assignment-scope`
  - if core roles missing, install `pi-subagents` so builtin definitions load
  - confirm files exist under `.pi/agents/**/*.md` or `~/.pi/agent/agents/**/*.md`
- Slot is `UNRESOLVED`:
  - use `/scc-substitute <slot-id>` or fix Assignment name
- Want logs:
  - run `/scc-log-path`
  - inspect `.pi/logs/subagent-control-centre.events.jsonl`
