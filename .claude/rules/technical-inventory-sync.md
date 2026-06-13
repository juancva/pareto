---
paths: ["**/*.ts", "**/*.tsx", "**/*.js", "**/*.py", "**/*.xs", "supabase/**/*.sql"]
---

# Technical Inventory Sync (Create / Update / Delete)

Keep `docs/architecture/technical-inventory/` in sync with the code whenever an artifact is created, materially changed, or removed, in any project that has that directory. The inventory is the DRY guard and the source for the clarity census; a stale inventory means the census loses items.

## Trigger

You just CREATED, materially CHANGED, or DELETED (via Write or Edit) a file that is one of:
- Function/service (`.xs`, `.ts`, `.js`, `.py`)
- React / React Native component (`.tsx`)
- React hook (`packages/hooks/**`, `use-*.ts(x)`)
- API endpoint / Route Handler / Edge Function
- Database function / RPC / stored procedure
- Scheduled task / cron job
- Table trigger / webhook handler
- Third-party integration handler (Stripe webhook, Twilio handler, Postmark template, etc.)
- AI tool, agent, or MCP server definition

"Materially changed" = the public interface moved (signature, props, params, return shape, RPC name) or the artifact's purpose changed. A typo or internal-only refactor that leaves the interface intact does NOT trigger this.

## Action

1. Check if `docs/architecture/technical-inventory/` exists in the project
2. If it does NOT exist, skip silently -- this rule only applies to DAC projects
3. If it exists, surface the variant that matches the operation:

CREATE:
```
[improvement: should-fix] New artifact created: "{file_name}".
Add it to docs/architecture/technical-inventory/{relevant_file}.md with:
- Name/path, one-line description (active verb), domain/category.
Want me to add the inventory entry?
```

UPDATE (interface or purpose changed):
```
[improvement: should-fix] Artifact interface changed: "{file_name}".
Its entry in docs/architecture/technical-inventory/{relevant_file}.md may be stale
(signature / props / return shape / RPC name). Want me to update the inventory entry?
```

DELETE (file removed):
```
[improvement: should-fix] Artifact removed: "{file_name}".
Remove its row from docs/architecture/technical-inventory/{relevant_file}.md (and any
cross-references) so the inventory does not point to dead code.
Want me to remove the inventory entry?
```

4. If user approves, apply the change matching the existing format in that inventory file
5. If a new domain section is needed, also remind: "This is a new domain -- also add a section header to the inventory file"
6. **Capability nudge:** if the change adds or removes a user-visible capability AND the project has `docs/product/template-capabilities.md` (or equivalent), also surface: "This changes a template capability -- run `/capture-capability` to keep template-capabilities.md in sync."

## Inventory file mapping

| Artifact type | Inventory file |
|---------------|---------------|
| Functions / services / helpers | `functions.md` |
| React / React Native components | `components.md` (or closest match) |
| React hooks | `hooks.md` (or closest match) |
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
- One reminder per file operation (create / update / delete), bundled at end of response
- If user declines, acknowledge and move on -- do not re-surface in same session
