# apps/web — CLAUDE.md

**Purpose:** the Next.js (App Router) web surface of the monorepo. Public marketing + landing, `(auth)` flows, and the `(app)` portal/admin sidebar layout.

**Stack:** Next.js 16 (App Router) · React 19 · Tailwind + shadcn/ui · TypeScript strict. Server state from Supabase via the canonical hooks in `packages/hooks`. Session via `lib/supabase/proxy.ts` (per-request client, never global).

**Where the rules live:**

- HOW (mechanism): the `project-standards` skill, reference files `frontend-ui`, `data-fetching`, `supabase-rpc-rls`, `backend-layers`, `observability-logging`, `testing-tooling`.
- Universal principles: the `standards` skill.
- Behavior + anchors + facts (routes, commands, conventions): root `../../CLAUDE.md`.
- Path-specific edit-time guards: `../../.claude/rules/*`.

Web-specific facts that are not HOW (routes, env var names, design-system search order) live in root `CLAUDE.md`. Do not duplicate them here.
