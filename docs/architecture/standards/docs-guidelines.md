---
TITLE: Documentation Standards
AI_CONTEXT: Load when creating, reviewing, or restructuring any doc file.
DEPENDENCIES: []
TECH:
  - nextjs
  - supabase
---

# Documentation Standards

This project follows the DAC (Documentation-as-Context) methodology. All documentation conventions — naming, frontmatter, manifest rules, pillar structure — are defined in the cross-project standard:

See `~/.claude/skills/standards/reference/process-discipline.md`

## Project-Specific Overrides

None currently. All DAC conventions follow the standard as-is.

## Key Rules

- `docs/index.yml` is the master manifest — AI reads it FIRST
- All files use `kebab-case.md` naming (no numerical prefixes)
- Every file has YAML frontmatter: ID, TITLE, AI_CONTEXT, DEPENDENCIES, TECH
- `TECH:` array in frontmatter — first value = primary technology owner. Must match `tech:` in index.yml. Use `[domain]` for tech-agnostic business logic.
- Every `index.yml` entry must include `tech:` (technology classification array)
- Stub files add `STATUS: not-implemented` to frontmatter
- English only for all documentation content
- No AI slop — every line must be actionable
- Link to `.claude/skills/project-standards/reference/` for cross-project rules — never duplicate
