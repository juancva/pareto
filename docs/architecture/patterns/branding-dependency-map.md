---
TITLE: Branding Dependency Map (app name + logo)
AI_CONTEXT: Load when changing the app name/logo, building admin-managed branding, or forking the template. Answers "what else depends on the brand identity and where do I change it".
DEPENDENCIES:
  - .claude/skills/project-standards/reference/supabase-rpc-rls.md
  - ../../features/multi-tenant/branding/README.md
TECH:
  - supabase
  - nextjs
STATUS: active
---

# Branding Dependency Map

The brand identity (name + logo) lives in **two layers** that behave differently.
Changing the name in `/admin/settings` updates the runtime layer everywhere; the logo
icon is a build-time asset and does not change from settings.

> Scope: this is the SINGLE-app brand identity (one `app_settings.app_name` for the whole
> deployment). Per-tenant branding (different logo per organization) is a separate, not-yet-built
> feature tracked in `docs/features/multi-tenant/branding/`.

## Layer 1: Runtime branding (editable from `/admin/settings`)

Stored in `public.app_settings` (key/value, `is_public` flag). Read server-side via
`getPublicAppSettings()` (`apps/web/lib/settings/get-public-app-settings.ts`, `unstable_cache`,
300s TTL, tag `public-app-settings`). The admin form (`upsertAppSettingAction`) invalidates the
tag on save and the mutation handler calls `router.refresh()`.

| Where it renders | File | Source |
|---|---|---|
| Browser tab `<title>` | `apps/web/app/layout.tsx` | `appName` |
| Sidebar (authenticated portal) | `apps/web/components/app-sidebar.tsx` | `appName` prop from `(app)/layout.tsx` |
| Marketing navbar + footer | `apps/web/app/(marketing)/layout.tsx` | `appName` (overrides `MARKETING_LOGO.title`) |
| Legal pages navbar + footer | `apps/web/app/legal/layout.tsx` | `appName` |
| Account site header | `apps/web/components/site-header.tsx` | `appName` |
| Outgoing emails (brand name) | `apps/web/lib/email/get-brand.ts` | `app_name` via service client (no cache) |
| Support email (login, etc.) | `apps/web/app/(auth)/login/page.tsx` | `support_email` |

Editable keys today (Zod-validated in `upsertAppSettingAction`): `app_name`, `support_email`,
`alert_email`. A fork adding a new key MUST add a variant to the discriminated union there.

### Live propagation across sessions

`apps/web/components/realtime/app-settings-listener.tsx` (mounted once in the root layout)
subscribes to the `app-settings-updates` broadcast and calls `router.refresh()` on
`settings_changed`, so every server-rendered consumer above picks up the new value live in
EVERY authenticated session (not only the admin who changed it).

This requires the `realtime.messages` SELECT policy "App settings topic all authenticated"
(migration `*_post_squash_security_hardening.sql`, Section B). Without it the broadcast is
silently dropped. The anonymous landing page cannot receive realtime (no auth = no private
channel); it picks up the new name on the next navigation (cache TTL 300s).

## Layer 2: Build-time branding (replaced in code when forking)

These are NOT in `app_settings` and do NOT change from `/admin/settings`. A fork edits them once.

| Asset | File | How to change |
|---|---|---|
| Logo icon (SVG) | `apps/web/components/pareto-logo.tsx` | Replace the SVG paths with your mark |
| Fallback app name | `apps/web/lib/settings/get-public-app-settings.ts` (`FALLBACK_APP_NAME`) | Used only if the RPC fails / returns no row |
| Marketing logo title default | `apps/web/lib/marketing/site-config.ts` (`MARKETING_LOGO.title`) | Overridden at runtime by `appName`; the default is a build-time fallback |
| Favicon / OG image | `apps/web/app/` (icon, opengraph-image conventions) | Replace the asset files |

## Rebrand checklist (when forking)

1. Runtime: change `app_name` in `/admin/settings` (or seed it in `supabase/seed.sql`).
2. Build-time: replace the SVG in `apps/web/components/pareto-logo.tsx`.
3. Build-time: set `FALLBACK_APP_NAME` and `MARKETING_LOGO.title` to your name.
4. Build-time: replace favicon + OG image assets.

## Planned: admin-managed logo + email branding variations

The intent is to move the logo (and per-channel email branding) into Layer 1 (admin-managed,
stored in `app_settings` + Supabase Storage) so a fork rebrands without touching code. When that
lands: the `app-settings-updates` realtime topic already reaches all authenticated users (Section
B above was scoped for exactly this), and `pareto-logo.tsx` becomes a component that reads a logo
URL from settings with the SVG as fallback. CONSTRAINT (security): the `settings_changed`
broadcast payload is `{event, key, updated_at}` only and is readable by all authenticated users,
so never put sensitive data in an `app_settings` KEY name.
