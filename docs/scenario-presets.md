# Scenario Presets

## Purpose
Team Presets now describe both Slot layout and execution shape.

## Core shape
Each preset may include:
- `mode`: `chain` or `parallel`
- `steps`: ordered chain plan
- `waves`: explicit parallel waves
- `slots`: 6-Slot dashboard assignment map
- `description`: human-readable summary

## Chain presets
- `steps` is the primary execution plan.
- A step may include:
  - `id`
  - `agent`
  - `requiredInputs`
  - `expectedOutputs`
  - `notes`
  - `pause: true` for planned hard review stops
- `slots` still defines visible dashboard assignments.

## Parallel presets
- `waves` is the primary execution plan.
- A wave contains step entries with:
  - `id`
  - `slotId`
  - `agent`
  - `notes`
- Preset should maximize parallel launch within each wave.
- `slots` still defines visible dashboard assignments.

## Active presets in UI
When a preset is applied, the banner shows:
- `preset:<name>`
- `mode:<chain|parallel>`

## Current shipped presets
- `feature-work` — chain
- `bugfix-triage` — chain
- `research-spike` — parallel
- `smoke-check` — utility preset
