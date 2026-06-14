# ADR 0016: Slot Identity Uses Stable Numeric IDs

- Status: Accepted
- Date: 2026-06-14

## Context
Future grid configurability can change render positions. Need stable references for assignments, presets, and run bindings.

## Decision
Use stable numeric slot identifiers:
- Format: `slot-1`, `slot-2`, ... `slot-n`
- Slot ID is independent from row/column render position.

## Rationale
- Preserves references across layout changes.
- Human-readable and easy to debug.
- Simpler than UUID while still stable.

## Consequences
### Positive
- Preset and assignment mappings remain durable.
- Easier migration when grid dimensions become configurable.

### Negative
- Requires explicit mapping from Slot ID to current render position.
