---
paths:
  - "docs/**"
  - ".claude/**"
  - "CLAUDE.md"
---

# Documentation Standards

## Language and Style
- ALL documentation in English (docs, rules, skills, commands, CLAUDE.md, code comments)
- Minimal emojis — only functional markers where they add scannability. Allowed: ✅ (pass/done), ❌ (fail/anti-pattern), ⚠️ (warning/caution). No decorative emojis.
- Write for AI consumption: explicit, unambiguous, actionable bullets over prose
- Use severity hierarchy in rules: `CRITICAL` > `MANDATORY` > `Standard`
- File naming: kebab-case for docs (`migration-safety-guide.md`), numbered prefix for ordered sections (`01-auth-vs-profile.md`)

## Portability (MANDATORY)
- Standards, rules, skills, and agents must be **project-agnostic** — they will be reused across projects
- Never hardcode the app name, domain, or project-specific values in rules/skills/agents
- Use "this project" instead of the app name
- Project-specific values (project IDs, API keys, domains) belong ONLY in: `.env.local`, `.claude/rules/<domain>-project.md`, or project-specific commands
- When a skill needs project-specific values (e.g., CORS domains), instruct to copy from an existing file rather than hardcoding

## Auto-loaded Context Budget
- Total auto-loaded content (CLAUDE.md + @ refs + rules without `paths:`) must stay under **500 lines**
- If over budget: split large files into index + sub-files, remove changelogs from indexes

## Index Files (files referenced via @ in CLAUDE.md)
- Must contain ONLY: title, brief description, "Most Common" hints (3-5), and index of sub-files
- NO changelogs — changelogs go in `<subfolder>/CHANGELOG.md`
- NO "Moved to" stubs — the index IS the navigation
- Target: under 50 lines per index file

## Split Pattern (for docs > 200 lines that are @ referenced)
- Create `<doc-name>/` subfolder alongside the index file
- Each sub-file covers ONE topic, self-contained
- Index links to sub-files with 1-line descriptions
- Add "Most Common (start here)" section with top 3-5 sub-files

## Changelogs
- Each doc domain has ONE `CHANGELOG.md` in its subfolder
- Format: `- YYYY-MM-DD: [change description]` (newest first)
- Keep last 20 entries max, archive older ones

## Cross-references
- Use relative paths (not absolute)
- One-directional: parent -> child, never circular
- Link to specific sub-file, not to index

## New Documentation
- Before creating a new doc, search if content already exists elsewhere
- Prefer extending existing docs over creating new files
- If a doc grows > 200 lines and is @-referenced: split it

## Rules Files (.claude/rules/)
- Each file = one domain (keep focused)
- Use `paths:` frontmatter for domain-specific rules (only load when relevant)
- No `paths:` for universal rules (code-quality)
- Total rules budget: under 300 lines combined
- Update factual data (test counts, file counts) when they change
