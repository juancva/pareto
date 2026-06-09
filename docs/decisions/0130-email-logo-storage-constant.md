# ADR-0130: Email logo is a Storage constant derived from SUPABASE_URL (not an app_setting)

**Status:** Accepted  
**Date:** 2026-06-08  
**Cross-ref:** ADR-0080 (two-adapters drift), ADR-0121 (email design system), ADR-0126 (send-email hook migration), `agent-os/standards/global/change-burden-of-proof.md`

---

## Context

Transactional emails (welcome, confirmation, recovery, magic link, email change) shipped a
**broken logo**: the recipient saw a broken-image icon plus the `alt` text.

Root cause: `app_settings.logo_url` was seeded as the **relative** path `"/email-logo.png"`, and
`getBrand` resolved it against `NEXT_PUBLIC_SITE_URL`. In the Edge Function that value is
`http://localhost:3000`, so real Resend sends embedded `<img src="http://localhost:3000/email-logo.png">`
— a host no external recipient can reach. (`findmyhome.dev`, the Resend sending domain, returns 404;
there is no deployed app behind it.)

**The physical rule:** an email shows its logo only if the recipient's mail client can open that
URL. So the email logo must live on a public URL that is independent of whether the frontend is
deployed. Supabase Storage provides exactly that in every environment (it is core to the stack).

`medprosshare` hit the same bug and fixed it by hardcoding an absolute remote Storage URL. That
works but bakes a specific project-ref into the code, which is wrong for a forkable template.

### Why not keep `logo_url` as a setting

Pareto produces **single-brand** apps (one brand per fork, like ~99% of SaaS). The best practice
for a single brand is a **fixed** logo in code/assets, not a runtime-editable value. `app_settings`
is for values an owner changes without a redeploy (`app_name`, `support_email`); a fixed logo there
is a constant disguised as a setting, and it teaches forks a confusing pattern. There was no
white-label requirement, so a DB-driven / admin-editable logo failed the change burden-of-proof
(no friction/fork-failure/security signal justified the machinery).

## Decision

The email logo is a **constant** served from Supabase Storage, with its absolute URL **derived at
runtime from `SUPABASE_URL`**. It is removed from `app_settings`.

1. **Bucket.** Declare a public `app-assets` bucket in `supabase/config.toml` and seed the PNG
   reproducibly via `objects_path` (`supabase/storage/app-assets/branding/email-logo.png`). The
   squashed baseline already grants public SELECT + admin write on this bucket.
2. **Derivation (both `getBrand` twins, ADR-0080).** `logoUrl = ${SUPABASE_URL}/storage/v1/object/public/app-assets/branding/email-logo.png`.
   Deriving from `SUPABASE_URL` is template-safe (no project-ref baked in) and auto-correct per
   environment: local `127.0.0.1:54321`, remote `https://<ref>.supabase.co`. An empty/absent base
   URL yields `undefined` so `EmailLayout` falls back to the text wordmark (never `<Img src="">`).
   `resolveLogoUrl` and the `logo_url` DB read are deleted.
3. **Local-dev rewrite.** Inside Supabase local the Edge Function sees `SUPABASE_URL` as the
   internal Docker gateway (`http://kong:8000`), unreachable from the host browser. The shared
   helper rewrites that one host to `127.0.0.1:54321` so Mailpit previews load the logo. Remote URLs
   are untouched; the Node adapter never sees `kong` so the rewrite is a no-op there (keeps the twins
   byte-identical).
4. **Guard.** Warn (never block) when sending a real email (`LOCAL_EMAIL_CAPTURE !== "true"`) with a
   local Storage URL — the one combination that silently breaks.

`NEXT_PUBLIC_SITE_URL` is retained only where emails build LINKS (button, dashboard), which are
frontend URLs and independent of the logo.

## Consequences

- **One brand, fewer moving parts.** No DB read, no `resolveLogoUrl`, no setting to misconfigure.
  The logo just works in local (Mailpit) and remote (Gmail) with zero manual config.
- **Reverts the prior model.** `logo_url` no longer exists in `app_settings`. Already-deployed
  environments keep an orphan row that nothing reads (harmless). Re-introducing a setting is cheap
  if a fork ever goes white-label.
- **PNG is mandatory.** Email clients do not render SVG, so the asset stays a PNG (the web/app logo
  remains the `ParetoLogo` SVG, unchanged — see the branding SSoT in `docs/fork-guide.md`).
- **Forks rebrand by replacing the file** at `supabase/storage/app-assets/branding/email-logo.png`
  and re-seeding (`db reset`). Documented in the fork guide.

## Verification

`db reset` creates the bucket and uploads the PNG; the object serves `200 image/png`. A local
recovery email (`LOCAL_EMAIL_CAPTURE=true`) is captured by Mailpit and renders `<img>` at the
host-reachable `127.0.0.1:54321` URL (host fetch returns `200 image/png`). Unit tests cover the
derivation, trailing-slash trim, `kong` rewrite, and the wordmark fallback in both adapters.
