---
TITLE: Documentation Standards
AI_CONTEXT: Load when creating, reviewing, or restructuring any doc file.
DEPENDENCIES: []
TECH:
  - nextjs
  - supabase
---

# Documentation Standards

This project follows the DAC (Documentation-as-Context) methodology. Conventions split by ownership:

- Cross-project (user-level SSoT): doc-writing style + language in `~/.agents/skills/standards/reference/process-discipline.md`; file naming in `~/.agents/skills/standards/reference/naming-conventions.md`.
- DAC-specific (this project): frontmatter, `index.yml` manifest, pillar structure. See `.claude/rules/dac.md` and Key Rules below.

## Project-Specific Overrides

None currently. All DAC conventions follow the standard as-is.

## Key Rules

- `docs/index.yml` is the master manifest — AI reads it FIRST
- 5-level depth: L1 Category (`architecture/`) → L2 Domain → L3 Sub-domain → L4 Module → L5 atomic file with pure rules
- A new `tech:` value matches the integration folder name
- All files use `kebab-case.md` naming (no numerical prefixes)
- Every file has YAML frontmatter: ID, TITLE, AI_CONTEXT, DEPENDENCIES, TECH
- `TECH:` array in frontmatter — first value = primary technology owner. Must match `tech:` in index.yml. Use `[domain]` for tech-agnostic business logic.
- Every `index.yml` entry must include `tech:` (technology classification array)
- Stub files add `STATUS: not-implemented` to frontmatter
- Language + doc style (English, no slop, functional emojis): user-level SSoT, see intro
- Link to `docs/standards/` for cross-project rules — never duplicate
