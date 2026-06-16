# ADR 0021: Scenario Preset Format with Chain and Parallel Modes

- Status: Accepted
- Date: 2026-06-15

## Context
Team Presets started as simple slot->assignment maps. The extension now needs scenario presets that express serial and parallel deployment shapes without losing 6-Slot dashboard compatibility.

## Decision
Adopt richer Team Preset format:
- `mode`: `chain` or `parallel`
- `steps`: ordered chain steps with optional `pause: true` gates
- `waves`: explicit parallel waves with `slotId` + `agent` pairs
- `slots`: visible 6-Slot dashboard assignment map remains the apply target

Banner reflects active preset and mode when a preset is applied.

## Rationale
- Keeps dashboard layout and apply behavior stable.
- Makes chain vs parallel intent explicit in data.
- Preserves room for human review gates and staged parallel waves.
- Avoids overloading a single slot map with two different orchestration styles.

## Consequences
### Positive
- Better fit for feature work, bugfix triage, and research spike scenarios.
- Preview can show execution shape, not just slot assignments.
- Later runtime orchestration work has a clearer data contract.

### Negative
- Preset file format becomes richer.
- Preview and docs need to explain mode/steps/waves clearly.
