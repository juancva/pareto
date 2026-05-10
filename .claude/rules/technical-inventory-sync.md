---
paths: ["**/*.ts", "**/*.tsx", "**/*.js", "**/*.py", "**/*.xs", "supabase/**/*.sql"]
---

# Technical Inventory Sync on Create

When creating a NEW artifact in any project that has `docs/architecture/technical-inventory/`:

## Trigger

You just created (via Write tool) a new file that is one of:
- Function/service (`.xs`, `.ts`, `.js`, `.py`)
- API endpoint / Route Handler / Edge Function
- Database function / RPC / stored procedure
- Scheduled task / cron job
- Table trigger / webhook handler
- Third-party integration handler (Stripe webhook, Twilio handler, Postmark template, etc.)
- AI tool, agent, or MCP server definition

## Action

1. Check if `docs/architecture/technical-inventory/` exists in the project
2. If it does NOT exist, skip silently -- this rule only applies to DAC projects
3. If it exists, surface:

```
[improvement: should-fix] New artifact created: "{file_name}".
Add it to docs/architecture/technical-inventory/{relevant_file}.md with:
- Name/path, one-line description (active verb), domain/category.
Want me to add the inventory entry?
```

4. If user approves, add the entry matching the existing format in that inventory file
5. If a new domain section is needed, also remind: "This is a new domain -- also add a section header to the inventory file"

## Inventory file mapping

| Artifact type | Inventory file |
|---------------|---------------|
| Functions / services / helpers | `functions.md` |
| API endpoints / routes | `api-endpoints.md` |
| Scheduled tasks / cron jobs | `tasks.md` |
| Table triggers / webhook receivers | `triggers.md` |
| Third-party integrations | `integrations.md` (or closest match) |
| AI tools / agents / MCP servers | `tools-agents.md` (or closest match) |

Adapt file names to the project's actual inventory structure.

## Scope exclusions

Do NOT trigger for:
- Test files (`*_test.*`, `*.test.*`, `*.spec.*`, `workflow_tests/`)
- Temp/bulk migration scripts (files with `temp_`, `bulk_`, `migration_` prefix)
- Config files (`.env`, `*.json`, `*.yml`)
- Documentation files (`*.md`)
- Type definitions / interfaces only

## Rule behavior

- Non-blocking: never stop development to force inventory sync
- Ask-first: always ask before writing inventory entries
- One reminder per file creation, bundled at end of response
- If user declines, acknowledge and move on -- do not re-surface in same session
