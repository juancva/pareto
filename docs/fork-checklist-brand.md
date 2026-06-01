---
TITLE: Brand fork checklist
AI_CONTEXT: Source-of-truth list of every place a forker must replace Pareto identity tokens (app name, primary color, font, border radius, logo). Read this before changing brand or before creating a clone-time skill that does the replacement.
DEPENDENCIES: ../apps/web/app/layout.tsx, ../apps/web/app/globals.css, ../apps/web/lib/marketing/site-config.ts, ../apps/web/components/pareto-logo.tsx, ../apps/web/public/, ../package.json, ../supabase/functions/send-email/index.ts
TECH: [nextjs, supabase, design]
---

# Brand fork checklist

Pareto ships brand identity (app name, primary color, font, border radius, logo) as **fork-time hardcoded** values, not runtime DB-driven settings. Research across ShipFast, MakerKit, Supastarter, Cal.com, and next-forge confirms this is the boilerplate norm: brand changes once per fork, so DB-driven admin UI adds round-trips and SEO complexity for zero benefit. ADR-0083 documents the decision.

This file is the SSoT of "where to change brand". A future clone-time skill can read this table and parametrize an `AskUserQuestion` flow.

## Replacement table

| Question to ask the fork | Pareto default | Files to update |
|---|---|---|
| App name? | `Pareto` | [apps/web/app/layout.tsx](../apps/web/app/layout.tsx) (`metadata.title.template`, `default`, `description`); [apps/web/lib/marketing/site-config.ts](../apps/web/lib/marketing/site-config.ts) (`MARKETING_LOGO.title`); [package.json](../package.json) (`name`); root [README.md](../README.md) fork narrative; [docs/product/template-capabilities.md](./product/template-capabilities.md) header |
| Primary color (hex)? | `#3367D6` (Pareto blue, OKLCH equivalent in `globals.css`) | [apps/web/app/globals.css](../apps/web/app/globals.css): `--primary` and `--primary-foreground` in both `:root` and `.dark` blocks. Convert hex to OKLCH (Tailwind v4 standard). |
| Border radius (px or rem)? | `0.625rem` | [apps/web/app/globals.css](../apps/web/app/globals.css) `--radius` in `:root`. All radius scales auto-derive via `calc()`. |
| Font family? | `Geist` (loaded via `next/font/google`) | [apps/web/app/layout.tsx](../apps/web/app/layout.tsx) line 2 (the `import` from `next/font/google`) and the `<body>` className referencing it. Pick from Google Fonts; cost: zero (next/font self-hosts). |
| Logo (SVG)? | Pareto SVG embedded in component | [apps/web/components/pareto-logo.tsx](../apps/web/components/pareto-logo.tsx) (replace SVG markup); [apps/web/public/](../apps/web/public/) (`favicon.ico`, `og-image.png`, `apple-icon.png`); rename component (`ParetoLogo` -> `MyAppLogo`) and update imports |

## Email constants (consume `app name`)

If the fork runtime-overrides app name via `app_settings.app_name` (existing key, public), the welcome / password-reset / email-change emails read it through the per-call `props.appName`. The hardcoded fallback is the string passed to `sendEmail` from each caller. For consistency:

- Caller helpers: search for `appName:` in `apps/web/lib/email/` and update the default
- Edge templates: [supabase/functions/send-email/index.ts](../supabase/functions/send-email/index.ts) `welcomeHtml`, `passwordResetHtml`, `emailChangeHtml` use `props.appName ?? "Our App"` -- keep the fallback or replace with the new app name

## What you do NOT change

- `organizations.name` in DB seed (`Northwind`, `Acme`): these are DEMO organizations for local development, not the app brand. Keep or replace as desired; they are not user-facing in the template.
- `app_settings.app_name` row in seed (`"Pareto"`): runtime fallback used by the edge function and `usePublicAppSettings()`. Replace with the new app name as a single SQL update.

## Why this is fork-time, not runtime UI

- **SEO / SSR:** Static `<title>` and `metadata` are perfect; DB-driven adds an async DB fetch to every page, plus `unstable_cache` complexity (and the existing `no-cookies-in-cache-scope` rule blocks the easy path).
- **Industry precedent:** ShipFast, MakerKit, Supastarter, Cal.com, next-forge all hardcode brand in config files. None ship a DB-driven brand UI in single-tenant SaaS.
- **Logo as code:** `/public/logo.svg` is CDN-served via Vercel/Cloudflare on every deploy; Supabase Storage adds CORS, signed URLs, and an extra round-trip with no benefit.
- **Multi-tenant white-label:** the only case where DB-driven brand earns its complexity. Pareto targets single-tenant SaaS; multi-tenant forks should add a `brand_settings` provider and wire it through root layout (see ADR-0083 "Out of scope" section for sketch).

## Companion rule

The `/start-here` skill (fork onboarding entry point) points here during the Supabase branch; a future version can read this table and run an `AskUserQuestion` flow that does the substitutions. Keep this file in sync when adding new brand-bearing surfaces.

## Standard reference

ADR-0083 (`docs/decisions/0083-admin-settings-cleanup.md`) -- decision context.
