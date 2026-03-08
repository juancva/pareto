# Git Workflow

Consistent branching, commits, and PRs keep the repo professional.

> **Analogía:** Como un sistema de correos — cada carta (commit) tiene remitente (tipo), asunto (mensaje corto), y contenido organizado. Si todos escriben igual, cualquiera puede leer el historial.

## Branch Naming

```
feat/user-authentication
fix/cart-total-calculation
chore/update-dependencies
refactor/payment-service
```

- Always lowercase, kebab-case
- Prefix matches commit type

## Conventional Commits

Format: `type(scope): imperative description` — scope optional but recommended.

| Type | Use for |
|------|---------|
| `feat` | New features or capabilities |
| `fix` | Bug fixes |
| `refactor` | Code changes that don't fix bugs or add features |
| `perf` | Performance improvements |
| `docs` | Documentation only |
| `test` | Adding or updating tests |
| `chore` | Dependencies, config, tooling |
| `style` | Formatting, whitespace (not CSS) |
| `build` | Build system or external dependencies |
| `ci` | CI/CD configuration |
| `revert` | Revert a previous commit |

- Imperative mood ("add" not "added"), < 72 chars, no period at end
- Body (optional): explain WHY, not WHAT. Wrap at 72 chars
- Use `/senior-commit` skill for automated generation

## Pull Request Format

```markdown
## Context
[Why this change? What problem does it solve?]

## Changes
**[Area 1]:**
- [Specific change with technical detail]

**[Area 2]:**
- [Specific change]

## Testing
1. [Step-by-step verification]
2. [Edge cases to test]

## Notes
- [Breaking changes, related PRs, deployment notes]
```

- Title < 70 characters
- Context explains WHY before WHAT
- Changes grouped by area (auth, db, frontend)
- Testing includes happy path + edge cases
- Use `/senior-pr` skill for automated generation

## Flow

```
feat/xxx ──PR──▶ dev ──PR──▶ main (production)
```

- `dev` = integration branch, always deployable to staging
- `main` = production, protected, requires PR approval
- Never commit directly to `main` or `dev`
- Delete feature branches after merge
