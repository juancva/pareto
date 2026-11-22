---
paths:
  - ".claude/**"
  - "docs/**"
  - "**/*.md"
  - "CLAUDE.md.template"
  - ".cursor/rules/**"
  - "docs-local/**"
---

# Documentation Standards

## Portability (MANDATORY)
- Standards, rules, skills, and agents must be **project-agnostic**, they will be reused across projects
- Never hardcode the app name, domain, or project-specific values in rules/skills/agents; write "this project"
- Project-specific values (project IDs, API keys, domains) belong ONLY in: `.env.local`, `.claude/rules/<domain>-project.md`, or project-specific commands
- When a skill needs project-specific values (e.g., CORS domains), instruct to copy from an existing file rather than hardcoding

## Auto-loaded Context Budget

Always-on = CLAUDE.md files + rules WITHOUT `paths:`. Target: under **500 lines** total; measure with `wc -l` before adding. A new rule gets `paths:` scoping or becomes a skill reference unless it applies to every file. Keep each rule file focused on one domain.
