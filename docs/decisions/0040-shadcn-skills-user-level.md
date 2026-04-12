---
ID: ADR-0040
TITLE: shadcn Skills as User-Level Auto-Invocable Context Injection
AI_CONTEXT: Load when evaluating shadcn skill setup, component code generation quality, or design system tooling decisions
DEPENDENCIES:
  - decisions/0035-third-party-ui-registries.md
  - decisions/0036-stay-radix-defer-base-ui.md
  - decisions/0037-shadcn-create-preset-migration.md
---

# 0040. shadcn Skills as User-Level Auto-Invocable Context Injection

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

shadcn/ui launched "Skills" (skills.sh), a context injection system that auto-exposes project config (preset, tokens, installed components, CLI reference) to AI assistants. Blueprint uses non-default config (radix-vega preset, OKLCH, Tailwind v4), making accurate context injection especially valuable. Without it, the AI generates generic shadcn code that may use wrong props, wrong component APIs, or reference non-existent imports.

## Considered Options

- **Install user-level only** (auto-activates in any project with `components.json`)
- **Install project-level in Blueprint** (forks inherit it)
- **Don't install** (rely on existing standards and MCP only)

## Decision Outcome

**Chosen:** User-level only. The skill is installed at `~/.agents/skills/shadcn/` with a symlink to `~/.claude/skills/shadcn`. It is NOT in the Blueprint repo (`.agents/` added to `.gitignore`).

Rationale: Blueprint is a boilerplate. Forks should not inherit AI tooling opinions. The skill benefits the developer (user-level), not the project consumers.

### Consequences

- AI generates shadcn code that matches the project's actual config (radix-vega, OKLCH, installed components) on first attempt
- Three complementary systems now cover the full workflow: shadcn MCP (discovery/install), shadcn Skills (code generation context), /find-ui-components (non-shadcn registries + mockups)
- Overlap between skill rules and agent-os standards requires periodic review when the skill updates (mitigated by converting overlapping standard sections to pointers)
- 5 new components installed in Blueprint to satisfy the skill's requirements (field, empty, spinner, toggle, toggle-group), bringing total to 33
- `design-system-enforcement.md` rule created as tiebreaker when skill and standards overlap
