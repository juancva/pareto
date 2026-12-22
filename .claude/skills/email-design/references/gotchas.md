# Email Design Gotchas (this template)

Read before editing email templates or `getBrand`.

### G1: {{ .ConfirmationURL }} must stay verbatim in the baked GoTrue templates

**Symptom:** auth links break (token unusable) after editing a GoTrue template or wiring tracking.
**Why it happens:** GoTrue injects the one-time token by substituting the literal Go variable `{{ .ConfirmationURL }}` at send time. Anything that rewrites the href destroys it: URL-encoding (`%7B%7B`), Resend click-tracking (rewrites href through a redirect), or wrapping in a proxy.
**Correct pattern:** pass `confirmUrl="{{ .ConfirmationURL }}"` as a plain string prop; React's HTML serializer preserves `{ . }` verbatim (spike-verified 2026-05-31). Never enable Resend click-tracking on auth emails. After baking, `grep -l "{{ .ConfirmationURL }}" supabase/templates/*.html` must list all 4.
**First seen:** 2026-05-31

### G2: getBrand returns undefined (not "") for logoUrl and postalAddress

**Symptom:** the welcome email shows a broken image icon even when no logo is configured.
**Why it happens:** `EmailLayout` renders `<Img src={logoUrl}>` when `logoUrl` is truthy-checked. If `getBrand` returned `""` (empty string) like it does for `supportEmail`, the layout would emit `<Img src="">`, which is a broken-image request in most clients.
**Correct pattern:** in `getBrand` (Node AND Deno), `logoUrl` and `postalAddress` return `string | undefined`. Trim the value; if absent, empty, or whitespace-only, return `undefined`. This is an intentional asymmetry with `supportEmail` (which stays `""` for backward compat across many call sites).
**First seen:** 2026-06-01

### G3: Two-adapter drift (ADR-0080)

**Symptom:** Edge email path type-mismatches or silently drops a field that the web path has (or vice versa).
**Why it happens:** there are two email adapters: Node (`apps/web/lib/email/index.ts` + `get-brand.ts`) and Deno (`supabase/functions/_shared/email.ts` + `get-brand.ts`). They are twins. A change to one (new `SendEmailOptions` field, new `Brand` field) that does not land in the other creates a gap between the two.
**Correct pattern:** any change to email-sending semantics or the `Brand` shape lands in BOTH files in the SAME PR. Verify both before committing.
**First seen:** 2026-05 (Fase 2-3)

### G4: hook templates do NOT reuse EmailLayout

**Symptom:** an AI "helpfully" refactors the 4 templates in `supabase/functions/send-email-hook/templates/` to import `EmailLayout` for DRY, and the function stops deploying.
**Why it happens:** `EmailLayout` lives in `apps/web` and uses its `@/` alias and npm install. The hook runs in Deno.
**Correct pattern:** share values through `supabase/functions/_shared/email-styles.ts` only. For visual parity, copy the style, do not import the component.

### G5: build-auth-templates.sh DB-fallback query is broken (latent)

**Symptom:** when APP_NAME/SUPPORT_EMAIL are not passed as args/env, the script's DB fallback silently produces empty values.
**Why it happens:** the fallback runs `SELECT app_name, support_email FROM get_public_app_settings()`, but that RPC returns generic `key, value, ...` columns, not `app_name`/`support_email` columns. The query errors and is swallowed by `|| true`.
**Correct pattern:** always pass APP_NAME and SUPPORT_EMAIL as args (as `pnpm dev:start` and `/setup-providers` do). If you need to fix the fallback, pivot the key/value rows (`SELECT value FROM get_public_app_settings() WHERE key = 'app_name'`) rather than selecting non-existent columns. Tracked as a follow-up finding, not yet fixed.
**First seen:** 2026-06-01
