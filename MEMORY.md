# Pareto (project memory for AI)

Short-lived facts and reminders that are easy to miss when skills are long or session context is thin.

## Test Accounts

Seed users (from `supabase/seed.sql`; loaded on `pnpm supabase:reset`):

| Key | Email | Password | App Role | Org Role | Org | UUIDs |
|---|---|---|---|---|---|---|
| admin | admin@example.com | Ab12345678. | admin | owner | Northwind | ...0010 |
| owner | owner@example.com | Ab12345678. | standard | owner | Acme | ...0011 |
| member | member@example.com | Ab12345678. | standard | member | Northwind | ...0012 |

Typed registry: `apps/web/tests/fixtures/test-users.ts` — includes `relatedTables` per persona.
Convention + grammar: `.claude/skills/project-standards/reference/testing-tooling.md`.
Real-mail capture (confirmation flows): Mailpit at `http://127.0.0.1:54324` (Supabase CLI, port 54324).
Env var canon: `TEST_USER_EMAIL` / `TEST_USER_PASSWORD` (aliases: SMOKE_TEST_*, QA_ADMIN_*, MAESTRO_TEST_*).
Personal per-project inbox: `.claude/test-identity.local.yml` (gitignored, see `.example` stub).

## Backend Layer Selection

Hierarchy: RPC > Edge Function > Route Handler > Server Action. Webhooks always in Edge Functions (rollback-safe). AI streaming in Route Handlers (Vercel AI SDK + Gateway). Server Actions only if they pass the 2-year web-only test. Full: `.claude/skills/project-standards/reference/backend-layers.md`, ADR: `docs/decisions/0062-backend-layer-selection.md`.

## `/thread-end` and `/session-end` vs documentation

- These flows **do not** spell out every doc file. When they say run **`/update-docs`**, that skill is the full checklist (inventory, app-snapshot, CHANGELOG, etc.).
- This repo is a **forkable boilerplate**: `/update-docs` **Phase 5.7** (skill `update-docs` in `~/.agents/skills/`) is not optional for “counts only”. It includes:
  - `docs/product/template-capabilities.md` (sections + verification counts when relevant)
  - **Value proposition / fork narrative**: intro and “why this template” bullets must match what actually ships
  - **Root `README.md`** must stay consistent with `template-capabilities.md` when the public pitch changes
- If a session only mentions “sync docs” or “inventory”, still apply Phase 5.7 when code changed template-facing behavior or when `template-capabilities.md` / `README.md` were edited.
