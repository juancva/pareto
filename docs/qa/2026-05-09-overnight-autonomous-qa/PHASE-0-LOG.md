# Phase 0 Preflight Log

Date: 2026-05-09
Branch: feat/adr-0082-audit-deferral
Operator: Claude (autonomous overnight)

## State checks

| Check | Result |
|---|---|
| Merge conflicts | CLEAN (`.git/MERGE_HEAD` absent, 0 UU files) |
| Dev server | UP on `http://localhost:3000` (Next.js 16.2.5 Turbopack, 248ms ready) |
| Supabase local | UP on `http://127.0.0.1:54321` |
| Mailpit (Inbucket) | UP on `http://127.0.0.1:54324`, REST API responding |
| Test users seed | `admin@test.com`, `owner@test.com`, `member@test.com` present |
| Test password | `Password123!` (all seed users) |
| Service role key | present in `apps/web/.env.local` |

## Baseline

| Tool | Result |
|---|---|
| `pnpm lint` | 0 errors, 7 warnings (pre-existing, do not block) |
| `pnpm typecheck` | 0 errors (turbo: 3 tasks successful, web + mobile + packages) |

## Routes discovered

Auth (`apps/web/app/(auth)/`): `/sign-up`, `/login`, `/forgot-password`, `/update-password`, `/sign-up-success`.

Account (potential duplication, flag for Phase 4.5):
- `apps/web/app/(account)/portal/account/page.tsx`
- `apps/web/app/(app)/account/page.tsx`
- `apps/web/app/(app)/admin/account/page.tsx` (admin-side, distinct purpose)

Admin (`apps/web/app/(app)/admin/`): `/admin/page.tsx`, `/admin/users`, `/admin/audit-logs`, `/admin/settings`, `/admin/dashboard`, `/admin/account`.

QA scope: tests target `/portal/account` (canonical per CLAUDE.md ADR-0047). The `(app)/account/page.tsx` route is flagged for Phase 4.5 dead-code review.

## Helpers created

- `scripts/qa/_lib/mailpit.mjs`
- `scripts/qa/_lib/db-assert.mjs`
- `scripts/qa/_lib/runner.mjs`
- `scripts/qa/README.md`

## Tooling

- `agent-browser` CLI installed at `~/.nvm/versions/node/v22.18.0/bin/agent-browser`. Sessions persist via `--session-name`.
- Mailpit REST API at `http://127.0.0.1:54324/api/v1/messages` (6 prior messages found, will be cleared per flow).

## Next

Phase 1: dispatch 3 parallel `test-writer` agents (Auth, Account, Admin). Each writes its plan + scripts under `scripts/qa/<area>-*.mjs`.
