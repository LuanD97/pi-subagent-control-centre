# ADR 0009: Team Presets Support Project-Local and User-Global Scopes

- Status: Accepted
- Date: 2026-06-14

## Context
Operators need reusable team presets across repos and repo-specific presets tied to project context.

## Decision
Support both storage scopes for Team Presets:
1. Project-local presets (repo-scoped)
2. User-global presets (cross-repo personal/shared)

Preset picker must display source scope label.

## Rationale
- Project scope captures domain-specific teams.
- User scope enables reusable personal/operator templates.
- Source label avoids ambiguity in similarly named presets.

## Consequences
### Positive
- Flexible reuse model.
- Better onboarding and team consistency.

### Negative
- Requires merge/precedence behavior in preset listing.
- Name collisions possible across scopes.

## Follow-up
Define collision handling and precedence rules in next ADR.
