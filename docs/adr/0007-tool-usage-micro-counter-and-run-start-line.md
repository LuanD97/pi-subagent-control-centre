# ADR 0007: Header Tool-Usage Counter and Synthetic Run-Start Event

- Status: Accepted
- Date: 2026-06-14

## Context
Need compact operational signal for tool activity without expanding tile footprint.
Need active run to look alive immediately even before first real stream event.

## Decision
1. Tile header includes per-run tool-usage micro-counter (example `tools: 3`).
2. On run start, emit synthetic event line: `+0s [state] running`.

## Rationale
- Header counter gives fast glanceable activity intensity.
- Synthetic start line avoids dead-looking active slots.

## Consequences
### Positive
- Better at-a-glance monitoring in fixed 6-slot grid.
- Immediate feedback after run launch.

### Negative
- Counter definition must stay consistent (counting rule required).
- Synthetic event is system-generated, not model/tool-originated.

## Follow-up
Define precise counting rule for `tools: N` in next decision.
