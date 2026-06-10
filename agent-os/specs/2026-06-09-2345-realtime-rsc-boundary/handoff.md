# Handoff: Realtime RSC-Boundary Fix + Enforcement

**Date:** 2026-06-09
**Repo:** `/Users/juancamilovasquezardila/code/pareto` (branch `dev`)
**Next step:** Run `/shape-spec` with this document as input, then execute the phased plan.
**Origin:** `/grill-me` session. All design decisions below are USER-CONFIRMED via interview. Do NOT re-litigate them.

## Problem (user-reported)

Two symptoms, one root cause:

1. Sidebar avatar/name (`apps/web/components/nav-user.tsx`) does not update live when the profile is edited in another tab/browser; requires page refresh.
2. Public legal pages (`/legal/terms`, `/legal/privacy`) do not reflect admin edits live in another browser.

Root cause: **realtime coverage stops at the React Query hook layer; RSC-rendered surfaces consuming the same entities have no refresh path.** Realtime infra itself is healthy (8/9 entity hooks wired, 5 SECURITY DEFINER broadcast triggers, 3+1 `realtime.messages` policies, 100% 4-event-lifecycle compliance).

## Verified codebase facts (do not re-explore; spot-check only)

- `useProfile()` already has realtime via `useRealtimeProfile` (`packages/hooks/src/use-realtime-profile.ts`, channel `user:{uid}:profile`, event `profile_updated`). NavUser simply does not consume it: `apps/web/app/(app)/layout.tsx` fetches profile server-side (via `requireActiveUser()`) and passes static props to `<AppSidebar>` → `<NavUser>`.
- `apps/web/app/legal/[slug]/page.tsx` is pure RSC: cookie-bound `createClient()` + `supabase.rpc("get_legal_page")`, `generateStaticParams`, no cache tag, no realtime. Broadcast trigger `broadcast_legal_pages_change()` → topic `legal-pages-updates` EXISTS but only the admin editor (`useLegalPages`) consumes it.
- `apps/web/lib/actions/admin/upsert-legal-page.ts` does NOT call `revalidateTag` (unlike `apps/web/lib/actions/app-settings.ts`, which does).
- `apps/web/components/realtime/app-settings-listener.tsx` = existing listener pattern: broadcast → debounced 1s `router.refresh()` (delay is deliberate: lets the server action's `revalidateTag` land first; keep this in the generic version). Mounted in root `apps/web/app/layout.tsx`.
- Migration `supabase/migrations/20260609120000_magic_link_login_toggle.sql` (TODAY) already created anon policy `"App settings topic anon"` on `realtime.messages`. Anon CAN join private topics (policy-only); replicate this pattern for `legal-pages-updates`.
- `realtime.messages` policies live in `20260531011802_post_squash_security_hardening.sql` (admin topics incl. `legal-pages-updates` gated by `is_admin()`; app-settings authenticated; profile owner-only).
- `supabase_realtime` publication contains `notifications` + `user_files`; `user_files` has NO consumer (loose end, see scope).
- Standards already existing: `agent-os/standards/supabase/realtime-by-default.md` (hook-layer only; the RSC gap is uncodified), `realtime-auth-event-lifecycle.md`, `realtime-cleanup.md`. ADRs 0098, 0113 (canonical data fetching: queryOptions factory + HydrationBoundary), 0129.
- Only 1 authorized `// realtime: skipped` exists (`usePublicAppSettings`, unauthenticated routes).

## Confirmed design decisions (user-approved, final)

1. **Two-primitive system, formally named** (add to root `CONTEXT.md` ubiquitous language):
   - **Mechanism A — "Live Query" (universal default):** client component reads the canonical entity hook; RSC prefetches via `queryOptions` factory + `HydrationBoundary` (ADR-0113 Hybrid tier). Mutable data NEVER travels as a static RSC prop into a client component.
   - **Mechanism B — "Live Refresh" (RSC-pure/anon surfaces only):** generic `RealtimeRefreshListener` client component (props: `channel`, `event`, debounce; default 1s deferred refresh) → `router.refresh()`. Never both mechanisms for the same UI.
2. **NavUser fix = Mechanism A:** NavUser consumes `useProfile()`; layout prefetches profile + HydrationBoundary (reuse/share the fetch `requireActiveUser` already does; avoid double fetch).
3. **Legal pages fix = Mechanism B + caching:**
   - Generalize `AppSettingsRealtimeListener` → `RealtimeRefreshListener` (app-settings becomes its first consumer; keep deferred-refresh race comment).
   - Mount listener for `legal-pages-updates` on the legal layout (scoped, not root).
   - New migration: anon+authenticated SELECT policy on `realtime.messages` for topic `legal-pages-updates` (mirror today's magic-link migration pattern, incl. the SQUASH NOTE about pg_dump dropping realtime policies).
   - Switch legal page to anon server client + cache with tag (per `.claude/rules/no-cookies-in-cache-scope.md`: `createAnonServerClient()`), add `revalidateTag(LEGAL_PAGES_TAG)` to `upsert-legal-page.ts`. Result: static-fast + fresh-on-load + live push.
4. **Enforcement, ALL four layers (user selected all):**
   - Update `agent-os/standards/supabase/realtime-by-default.md`: new "RSC boundary" section + two-mechanism decision tree + golden rule. Use `/create-agentos-standard` workflow conventions for edits (memory: never raw-Write standards), then `/check-what-needs-updating`.
   - New edit-time rule `.claude/rules/realtime-rsc-boundary.md` (model it on `.claude/rules/entity-hook-ssot.md`): trigger when an RSC fetches a mutable listed entity and passes it as prop to a client component without prefetch+HydrationBoundary or a listener; flag `[realtime-rsc-boundary: should-fix]`.
   - Update `agent-os/standards/global/review-foundations-axis.md` realtime section to include the RSC boundary (note: `sync-foundations-axis.sh` + foundations-axis-drift rule exist; sync mirrors after edit).
   - Add `canonical-module-patterns.md` entry: "realtime surface" category, NavUser = Live Query exemplar, legal pages = Live Refresh exemplar.
   - Name both patterns in `CONTEXT.md`.
5. **Scope = full census (user chose the wider option):** also (a) verify end-to-end that marketing navbar/footer appName gets anon push after today's migration (two-browser test), (b) decide `user_files` in the realtime publication (document intent or remove; propose, ask user), (c) verify mobile parity (mobile profile UI consumes `useProfile()` from `packages/hooks`).
6. **Execution = `/shape-spec` first** (phased YAML plan, smoke_checkpoints like "edit terms in browser A, see update in B without refresh", review tiers, one commit per task), then implement on `feat/*` branch from `dev`.

## Gotchas the implementer must respect

- Realtime hooks MUST handle the 4-event lifecycle (TOKEN_REFRESHED, SIGNED_IN, SIGNED_OUT, USER_UPDATED) + SIGNED_OUT-during-setup race; the generic listener inherits the existing app-settings listener's handling. Standard: `supabase/realtime-auth-event-lifecycle.md`.
- Broadcast beats `revalidateTag` (race): keep the 1s deferred/debounced refresh in the generic listener (see comment in `app-settings-listener.tsx` lines ~35-41).
- `queryOptions` factories live in `packages/hooks/src/queries/<entity>.ts` with NO `"use client"` (entity-hook-ssot rule, "use client wall" note).
- After committing the migration: run `supabase db reset` (memory: db-reset-after-migration-commit) + smoke-test policies (anon can join `legal-pages-updates`, non-admin authenticated too if policy includes them).
- realtime: `pg_dump --schema=public` drops `realtime.messages` policies; new migration needs the SQUASH NOTE convention (see `20260609120000` migration).
- Hydration: client components inside streamed Suspense may need the mounted-gate pattern alongside HydrationBoundary (memory: hydration mismatch fix 2026-05-31).
- New artifacts (listener component, rule, standard) → update `docs/architecture/technical-inventory/` (rule: technical-inventory-sync) and run `/update-docs` post-feature.
- Quality gates feat→dev: `npx tsc --noEmit && pnpm lint`, `/deslop`, `/full-review-loop`.

## Suggested skills (in order)

1. `/shape-spec` — turn this handoff into the phased plan (it dispatches plan-critic for 5+ tasks). Pass this file as the spec input.
2. `/agent-os:inject-standards` or `/standards-for-agent --mode build` — load `supabase/realtime-by-default`, `realtime-cleanup`, `realtime-auth-event-lifecycle`, `global/data-fetching-strategy`, `global/entity-hook-ssot` before coding.
3. `/create-agentos-standard` — for the standard edits (never raw-Write), then `/check-what-needs-updating`.
4. `/senior-commit` — after each plan task.
5. `/full-review-loop` + `/update-docs` — pre-merge gates.
6. `/record-decision` — likely 1 ADR: "Realtime RSC boundary: two-primitive system (Live Query / Live Refresh)".

## What was explicitly ruled out

- Listener + `router.refresh()` for NavUser (rejected: slower, re-runs whole RSC tree, ignores existing hook).
- "Both mechanisms on the same UI" (redundant, double cost).
- Leaving legal pages fresh-on-load only (user explicitly wants live push as a template demo of the listener pattern for forks, despite the anon-websocket cost; CaC-for-forks justification).
