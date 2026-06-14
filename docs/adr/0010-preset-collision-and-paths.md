# ADR 0010: Preset Name Collision Handling and Storage Paths

- Status: Accepted
- Date: 2026-06-14

## Context
Team presets exist in two scopes (project-local and user-global). Same preset name can appear in both.

## Decision
1. Storage paths:
   - Project-local: `.pi/presets/subagent-teams.json`
   - User-global: `~/.pi/agent/presets/subagent-teams.json`
2. Collision handling:
   - Do not silently override.
   - Show both presets in picker with explicit scope suffix/label.
   - User selects desired one.

## Rationale
- Explicit selection prevents hidden behavior.
- Scope-specific files keep ownership clear.
- Predictable for teams and onboarding.

## Consequences
### Positive
- No surprise overrides.
- Clear provenance of preset source.

### Negative
- Picker may show duplicate names.
- Slightly more UI clutter in large preset catalogs.
