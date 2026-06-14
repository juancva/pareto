# Documentation Standards

## Language and Style
- ALL documentation in English (docs, rules, skills, commands, CLAUDE.md, code comments)
- Minimal emojis, only functional markers where they add scannability. Allowed: ✅ (pass/done), ❌ (fail/anti-pattern), ⚠️ (warning/caution). No decorative emojis.
- Write for AI consumption: explicit, unambiguous, actionable bullets over prose
- Use severity hierarchy in rules: `CRITICAL` > `MANDATORY` > `Standard`

## Portability (MANDATORY)
- Standards, rules, skills, and agents must be **project-agnostic**, they will be reused across projects
- Never hardcode the app name, domain, or project-specific values in rules/skills/agents
- Use "this project" instead of the app name
- Project-specific values (project IDs, API keys, domains) belong ONLY in: `.env.local`, `.claude/rules/<domain>-project.md`, or project-specific commands
- When a skill needs project-specific values (e.g., CORS domains), instruct to copy from an existing file rather than hardcoding

## Auto-loaded Context Budget (progressive-disclosure model)

Skills load **ON DEMAND**, they do NOT count toward the always-on budget.

Always-on = CLAUDE.md files + rules WITHOUT `paths:`. Target: under **500 lines** total.

Post-migration actuals (ADR-0133; standards HOW now lives in on-demand skills, not always-on):
- User CLAUDE.md: ~76 lines
- Root CLAUDE.md: ~151 lines
- No-paths rules: ~90 lines (`dac.md`, `documentation.md`, `supabase-project.md`)
- Total always-on: ~317 lines (~183 headroom under 500)

Rules WITH `paths:` frontmatter are lazy (on-demand, load only on matching files). Keep each focused but no hard line cap. New always-on rules erode the headroom above; prefer `paths:` scoping or a skill reference.

Reference files inside skills are on-demand and uncapped individually.

## Rules Files (.claude/rules/)
- Each file = one domain (keep focused)
- Use `paths:` frontmatter for domain-specific rules (only load when relevant)
- No `paths:` for universal rules (code-quality)
