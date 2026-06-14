# Subagent Planning Handoff

## Session Goal
Improve subagent usage strategy and decide whether custom extension control panel/dashboard needed.

## What decided
- Builtin `pi-subagents` agent types: `scout`, `planner`, `worker`, `reviewer`, `context-builder`, `researcher`, `delegate`, `oracle`.
- Custom definitions supported as:
  - custom **agent**
  - custom **chain**
- Recommended default orchestration pattern:
  - single writer
  - parallel read/review/validation agents
  - explicit human decision gates for scope/product choices

## How to define custom agents
### Option A: management API (through assistant/tool)
```ts
subagent({ action: "list" })
subagent({
  action: "create",
  config: {
    name: "reviewer-lite",
    package: "myteam",
    description: "Fast review pass",
    systemPrompt: "Review diffs for correctness, tests, simplicity.",
    systemPromptMode: "replace",
    model: "anthropic/claude-sonnet-4",
    tools: "read,grep,find,ls,bash"
  }
})
subagent({ action: "get", agent: "myteam.reviewer-lite" })
subagent({
  action: "update",
  agent: "myteam.reviewer-lite",
  config: { thinking: "high" }
})
```

### Option B: file-based agent
Create markdown agent in:
- project scope: `.pi/agents/**/*.md` (preferred, repo-specific)
- user scope: `~/.pi/agent/agents/**/*.md`

Minimal example:
```md
---
name: reviewer-lite
package: myteam
description: Fast review pass
model: anthropic/claude-sonnet-4
tools: read,grep,find,ls,bash
systemPromptMode: replace
inheritProjectContext: true
inheritSkills: false
---

Review diffs for correctness, tests, and maintainability.
```

## Dashboard decision guidance (outside Pi-specific)
Build control panel if any true:
- >20 async runs/day
- multi-person handoffs
- compliance/audit trace needed
- frequent blocked/unknown run states

Skip dashboard for now if:
- solo/small usage
- low run volume
- easy manual tracking

## Recommended MVP control panel
1. Run list: queued/running/blocked/done
2. Per-run timeline/events
3. Attention queue (needs decision)
4. Evidence pane (diff/tests/validation)
5. Controls: resume/interrupt/retry
6. Cost/tokens/time metrics

## Suggested next steps
- [ ] Create 2–3 custom agents first (`reviewer-lite`, `planner-strict`, `worker-safe`)
- [ ] Pilot 1 week with run logs only
- [ ] Track pain points: blocked runs, unclear ownership, rework rate
- [ ] If pain persists, implement dashboard MVP above

## Open questions
- Which model/provider constraints apply for your team?
- Need project-scoped agents only, or shared user-scoped library?
- Need approval workflow (human gate) before writer steps?
