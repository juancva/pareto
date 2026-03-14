---
ID: ADR-README
TITLE: Architecture Decision Records — Conventions
AI_CONTEXT: Load when creating a new ADR or reviewing past decisions. Contains the template and rules for the docs/decisions/ folder.
DEPENDENCIES: []
TECH: [domain]
---

# Architecture Decision Records

Lightweight records of significant architectural decisions. Format: [MADR 4.0 minimal](https://adr.github.io/madr/).

## When to write an ADR

- Choosing between two or more viable technical approaches
- Adopting or dropping a technology, library, or pattern
- Making an architectural choice that constrains future work
- Overriding or deviating from an existing standard

**Do NOT write an ADR for:** routine coding decisions, bug fixes, style choices already covered by agent-os standards, or anything that can change freely without cascading consequences.

## Template

File: `docs/decisions/NNNN-kebab-title.md` (4-digit zero-padded number, auto-assigned)

```markdown
---
ID: ADR-NNNN
TITLE: Decision Title
AI_CONTEXT: Load when [trigger — e.g., "making auth decisions" or "choosing logging approach"]
DEPENDENCIES: []
ticket: [optional URL — Linear LIN-123, ClickUp, GitHub #123]
---

# NNNN. Decision Title

**Date:** YYYY-MM-DD
**Status:** accepted

## Context and Problem Statement

[2-4 sentences describing what problem or situation led to this decision]

## Considered Options

- **[Option A — chosen]** — brief description
- **[Option B — rejected]** — brief description

## Decision Outcome

**Chosen:** [Option A] — [1-2 sentence explanation of why]

### Consequences

- [What becomes easier or better]
- [What is constrained or harder]
```

## Rules

- **Immutable:** Never edit a past ADR. If a decision changes, create a new ADR with `Status: superseded by NNNN` on the old one.
- **Numbering:** Sequential 4-digit, zero-padded (`0001`, `0012`, `0123`). Assigned by `/record-decision` skill.
- **Status values:** `accepted` | `superseded by NNNN` | `deprecated`
- **Language:** English only
- **No AI slop:** Every line actionable. Skip sections if they add no value.
- **Ticket field:** Optional. Works with any PM tool URL (Linear, ClickUp, GitHub Issues).

## Quick creation

Run `/record-decision` to create an ADR conversationally — the skill handles numbering, template, and `docs/index.yml` registration.

## Related

- `/record-decision` — skill for creating ADRs quickly
- `/ship-feature` — closes the build loop after shipping (step 6 before ADR step 7)
- `agent-os/standards/global/documentation-structure.md` — full DAC standards
