# ADR 0004: Tile Stream Preview Uses Single-Line Snippet

- Status: Accepted
- Date: 2026-06-14

## Context
3x2 grid density makes multi-line live stream previews noisy and unstable.
Need predictable, readable per-tile stream display.

## Decision
Each slot tile shows only the latest 1 line of live stream text.

## Rationale
- Reduces visual jitter.
- Preserves agent-name and status visibility in compact tile.
- Keeps layout stable across terminal sizes.

## Consequences
### Positive
- Readable grid at default 6 slots.
- Faster glanceability.

### Negative
- Loses near-term stream history in tile itself.
- Requires detail view/pane later for deeper inspection.

## Follow-up
Phase 2+ may add focused details pane showing full stream and tool timeline for selected slot.
