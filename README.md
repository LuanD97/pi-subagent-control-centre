# Subagent Control Centre

Pi TUI extension for launching and monitoring subagent work from a 6-slot dashboard.

## Install

Project-local install:

```bash
pi install git:git@github.com:LuanD97/pi-subagent-control-centre.git -l
```

If you want upstream builtin roles available too, install `pi-subagents`:

```bash
npx pi-subagents
```

## Use

1. Start Pi in a repository with this extension installed.
2. Launch dashboard state:
   - `/scc-state`
3. Preview Team Preset:
   - `/scc-preset-preview feature-work`
4. Deploy preset or one Slot:
   - `/scc-deploy chain feature-work "Fix auth flow"`
   - `/scc-deploy parallel research-spike "Explore options"`
   - `/scc-deploy 1 "Single-slot run"`

## Scenario presets

Current shipped presets:
- `feature-work` — chain
- `bugfix-triage` — chain
- `research-spike` — parallel
- `smoke-check` — utility preset

Preset details live in `docs/scenario-presets.md`.

## Custom agent

Repo-shipped custom extra:
- `prototyper`

Use it for quick sketches, pseudo-code, and throwaway prototype runs.

## Commands

Authoritative command glossary: [`docs/command-reference.md`](docs/command-reference.md)

## Preset files

- Project preset file: `.pi/presets/subagent-teams.json`
- User preset file: `~/.pi/agent/presets/subagent-teams.json`

## Troubleshooting

- No Roles in picker:
  - confirm `pi-subagents` is installed
  - confirm `.pi/agents/**/*.md` exists for custom agents
  - use `/scc-role-pick <1..6>` for manual Slot Role selection
- Need event log:
  - inspect `.pi/logs/subagent-control-centre.events.jsonl`
