# ADR 0001: Fixed Slot Assignment Model and Preset Application

- Status: Accepted
- Date: 2026-06-14

## Context
Need Pi TUI extension to visualize and operate up to 6 subagents in 3x2 grid.
Need stable mental model for inactive/active slots, presets, and later controls.

## Decision
1. Use fixed **Slot** model (6 persistent positions), not dynamic "top active runs" list.
2. Bind agent definitions to slots via **Assignment**.
3. Track executions as **Run** objects per slot.
4. Visual state:
   - inactive/empty slots gray
   - active running slots red border
5. Support **Team Preset** and manual per-slot assignment.
6. Build in phases:
   - Phase 1 read-only monitor
   - Phase 2 keyboard controls

## Rationale
- Fixed slots match operator expectation: always 6 eligible places.
- Separation of Assignment vs Run avoids confusion between agent identity and one execution instance.
- Presets speed setup; manual overrides keep flexibility.
- Phased delivery lowers implementation risk.

## Consequences
### Positive
- Predictable UI layout.
- Clear inactive placeholders.
- Easy handoff and shared language for future contributors.

### Negative
- Need explicit preset-application policy when preset has fewer/more assignments.
- Extra state management per slot.

## Resolution Note
Preset unmatched-slot policy resolved in ADR 0002:
- applying preset clears unmatched slots to gray placeholders.
