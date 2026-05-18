---
ID: ADR-0083
TITLE: Admin Settings Cleanup (brand fork-time, notifications real, auth/roles deleted)
AI_CONTEXT: Load when working on /admin/settings, brand identity, notification gating, roles & permissions UI, or fork-time customization patterns.
DEPENDENCIES:
  - ./0046-roles-and-permissions-as-rls.md
  - ./0062-backend-layer-selection.md
  - ./0077-audit-log-placement-server-action-not-rpc.md
TECH: [nextjs, supabase, design]
---

# 0083. Admin Settings Cleanup

**Date:** 2026-05-08
**Status:** accepted

## Context and Problem Statement

`/admin/settings` shipped 5 tabs of which 4 were partially or fully orphaned UI:

| Tab | State before |
|---|---|
| General (brand: app name, color, font, radius, logo) | Persisted to `organizations.brand_settings` JSONB but never applied globally. Font is hardcoded `next/font`, app name hardcoded in `layout.tsx` and `MARKETING_LOGO`, logo never read back. Live preview only worked while editing the form. |
| General (Reset data button) | Dialog wired to UI; server action returned `toast.error("Not yet implemented")`. |
| Auth & Security (3 controls) | All `disabled`. Email confirmation hardcoded in `appConfig.ts`, password strength hardcoded "Medium" in validator, session timeout never implemented. |
| Notifications (5 toggles) | All `disabled`. Welcome / password-reset / email-change emails fired unconditionally. No `app_settings` rows existed for these flags. |
| Roles & Permissions (matrix) | Hardcoded array showing 3 roles (Admin, Member, Viewer) when only 2 exist in DB (`admin`, `standard`). UI lied about the actual role model. ADR-0046 already documented this as read-only. |
| Legal (terms + privacy) | Fully wired: `legal_pages` table, `upsert_legal_page` RPC with optimistic concurrency, Realtime broadcast, `/legal/[slug]` consumer. |

For a forkable boilerplate, every tab inherited by every fork that did nothing was active tech debt. The user explicitly asked to remove placeholders so the runtime UI only contains what is real.

## Considered Options

### Option A. Implement everything properly (full runtime brand provider, real password rules in DB, RBAC matrix driven by data)

Significant scope: new root-layout provider for brand, runtime CSS injection, password rules persisted and applied at signup, role table + permission matrix table, edge function reads. Multi-week effort. Most of it (especially brand) duplicates fork-time decisions that the boilerplate target (single-tenant SaaS) makes once per fork.

### Option B. Delete everything, keep only Legal

Honest but throws away the one signal that *some* admin-level config is reasonable (notification gating). Forks would have to re-add notification flags from scratch when they want to disable welcome email.

### Option C (chosen). Surgical separation: brand goes fork-time, notifications go real (minimal), auth/roles/reset go away

- **Brand (color, font, radius, logo, app name):** delete admin UI. Document fork-time replacement points in `docs/fork-checklist-brand.md`. A future clone-time skill reads that table and runs `AskUserQuestion` to substitute. Industry research (ShipFast, MakerKit, Supastarter, Cal.com, next-forge) confirms zero major boilerplates ship a DB-driven brand admin UI for single-tenant SaaS.
- **Notifications:** ship 1 flag (`email_welcome_enabled`) backed by `app_settings`. Edge function reads it via service-role-only `get_notification_flag(p_key)` RPC and skips sends when disabled. UI shows 1 functional toggle with optimistic UI + realtime sync between admin sessions. Security-alert templates (`password-reset`, `email-change`) emit unconditionally because they are mandatory account-recovery flows; gating them would let an admin lock users out. Forks add more flags via existing `upsert_app_setting` RPC + `TEMPLATE_FLAG_MAP` extension.
- **Auth & Security:** delete the entire tab. The 3 controls were placeholders. Email confirmation is a Supabase config decision (`config.toml`), not a runtime app setting; password strength is a code decision (validator); session timeout requires Supabase config + custom enforcement. None of these belong in a runtime admin UI for a boilerplate.
- **Roles & Permissions:** delete the entire tab. ADR-0046 already established RLS as the role model. The hardcoded matrix lied about Pareto's actual two-role system (`admin`, `standard`). Forks that want a richer permission UI should design it on real data, not a static array.
- **Reset data button:** delete. RPC was never implemented; the UI showed a dialog that errored on submit. Hard delete + soft delete patterns already exist via per-entity admin actions.
- **Legal:** unchanged (it works, ADR-0078 covered it).

## Decision Outcome

**Chosen: Option C.**

Resulting `/admin/settings` has 2 tabs:

1. **Notifications:** 1 functional toggle backed by `app_settings`, gated in `send-email` edge function.
2. **Legal:** terms + privacy editors (unchanged).

Path stays at `/admin/settings`; no router migration needed.

### Implementation summary

- **Migration `20260508120000_admin_settings_cleanup.sql`:**
  - DROP `update_brand_settings(jsonb)`, `get_my_brand_settings()`, `organizations.brand_settings` column
  - INSERT 1 row in `app_settings`: `email_welcome_enabled` (default `true`, `is_public=false`)
  - CREATE `get_notification_flags()` RPC (admin-only, returns jsonb)
  - CREATE `update_notification_flag(p_key, p_value)` RPC (admin-only, key whitelist server-side)
  - CREATE `get_notification_flag(p_key)` RPC (service_role only, fail-open)
- **Edge function `send-email`:** reads `get_notification_flag` for known templates via `TEMPLATE_FLAG_MAP`. When disabled, returns `200 { skipped: true }` and logs `email_logs.status='skipped'`. Fail-open on RPC errors so security-critical emails never silently drop.
- **Server action `apps/web/lib/actions/notification-flags.ts`:** Zod-validated `key` (whitelist) + `value` (boolean), `withAction({ guard: "admin" })`, fire-and-forget audit log via `logAudit`.
- **Hook `apps/web/lib/hooks/use-notification-flags.ts`:** `useNotificationFlags()` query + Realtime subscription on `app-settings-updates` channel; `useToggleNotificationFlag()` mutation with optimistic UI + rollback on error.
- **UI `apps/web/components/admin/admin-settings-tabs.tsx`:** completely rewritten. 2 tabs (notifications + legal). Notifications tab uses skeleton on load, error state with role="alert", optimistic switches.
- **Deleted files:** `brand-settings-form.tsx`, `brand-settings-fields.tsx`, `use-token-preview.ts`, `lib/actions/brand-settings.ts`, `types/brand-settings.ts`, `tests/unit/actions/brand-settings.test.ts`.
- **Updated tests:** `tests/unit/security/security-definer-grants.test.ts` (removed brand RPCs from authenticated/anon allow lists; added notification RPCs).
- **Seed:** removed `brand_settings` from `organizations` INSERT.

## Why these specific notification flag choices

We deliberately ship only 1 flag, not the original 5 toggles, to avoid repeating the mistake we just deleted. Each flag must gate REAL emit code AND be safe to disable:

- `email_welcome_enabled` -> `welcome` template (marketing/onboarding nicety; safe to disable)

Security-alert templates (`password-reset`, `email-change`) are NOT gateable: they are mandatory account-recovery flows. Disabling password-reset would lock users out; disabling email-change confirmation would hide credential changes from the legitimate account owner. Both emit unconditionally.

The 3 placeholder flags from the old UI (new device login, new user admin email, system error admin email) had no emit code. Shipping them as DB rows would just push the "looks done but isn't" problem one layer deeper. Forks that wire the corresponding emit code add the flag at that point.

## Out of scope

- **Multi-tenant white-label brand UI:** valid pattern when the SaaS rents its UI to customers (each customer sets their own logo). Would need: `brand_settings` per-tenant table, root layout provider that fetches once per session, CSS variable injection at the document root, font dynamic loading. Pareto target is single-tenant; multi-tenant forks should add this layer themselves.
- **Reset data:** if a fork needs it, add a `reset_application_data()` SECURITY DEFINER RPC scoped to non-auth tables, plus a re-auth check via `auth.signInWithPassword`. Not template-default because most forks never need it and demo-reset is achievable via `pnpm supabase:reset`.
- **Auth & Security UI:** if a fork wants admin-controlled password rules or session timeout, the path is: add `app_settings` rows, read them in the validator and proxy.ts respectively, build the UI. None of this is template-default.

## Consequences

- **Positive:** Forks inherit only working UI. The 2 notification flags solve a real "I want to mute welcome emails during seeding" pain point. Brand fork is documented in one file (`fork-checklist-brand.md`) ready for a clone-time skill. Test surface stays accurate (no orphan tests for deleted code).
- **Negative:** Forks that wanted runtime brand control must add it themselves. Mitigation: fork checklist is precise; multi-tenant pattern sketched in "Out of scope".
- **Migration risk:** The DROP COLUMN + DROP FUNCTION is destructive. Local dev recovers via `supabase db reset`. Existing forks that already customized their brand via the old UI lose those values; they should re-apply via the fork checklist.

## References

- Research source: ShipFast `config.ts`, MakerKit `apps/web/config/app.config.ts`, Supastarter `apps/{marketing,saas}/config.ts`, Cal.com `packages/lib/constants.ts`, Vercel next-forge.
- ADR-0046: roles & permissions as RLS (read-only matrix decision, now removed entirely)
- ADR-0062: backend layer selection (RPC > Edge Function chosen for the gating path)
- ADR-0077: audit log placement (server action, not RPC)
- Fork checklist: `docs/fork-checklist-brand.md`
