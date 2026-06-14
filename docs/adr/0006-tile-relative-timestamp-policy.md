# ADR 0006: Tile Event Line Uses Compact Relative Timestamp from Run Start

- Status: Accepted
- Date: 2026-06-14

## Context
Tile stream line has tight space budget but operator still needs time context.

## Decision
- Prefix tile event line with compact relative timestamp.
- Timestamp base is run start time.
- Format examples: `+12s`, `+3m`, `+1h`.
- No millisecond precision.

## Rationale
- Preserves line space while adding timing context.
- Run-start-relative time is stable and easy to reason about.

## Consequences
### Positive
- Better operator situational awareness in compact grid.
- Consistent timeline interpretation across event types.

### Negative
- Less precision than full timestamps.
- Absolute ordering across different slots still needs detail view/log.
