# Email Design Gotchas (this template)

Non-obvious failure modes seen during the email design-system build (Fases 0-4, 2026-05/06). Read before editing email templates or `getBrand`.

### G1: {{ .ConfirmationURL }} must stay verbatim in the GoTrue href

**Symptom:** auth links break (token unusable) after editing a GoTrue template or wiring tracking.
**Why it happens:** GoTrue injects the one-time token by substituting the literal Go variable `{{ .ConfirmationURL }}` at send time. Anything that rewrites the href destroys it: URL-encoding (`%7B%7B`), Resend click-tracking (rewrites href through a redirect), or wrapping in a proxy.
**Correct pattern:** pass `confirmUrl="{{ .ConfirmationURL }}"` as a plain string prop; React's HTML serializer preserves `{ . }` verbatim (spike-verified 2026-05-31). Never enable Resend click-tracking on auth emails. After baking, `grep -l "{{ .ConfirmationURL }}" supabase/templates/*.html` must list all 4.
**First seen:** 2026-05-31

### G2: getBrand returns undefined (not "") for logoUrl and postalAddress

**Symptom:** the welcome email shows a broken image icon even when no logo is configured.
**Why it happens:** `EmailLayout` renders `<Img src={logoUrl}>` when `logoUrl` is truthy-checked. If `getBrand` returned `""` (empty string) like it does for `supportEmail`, the layout would emit `<Img src="">`, which is a broken-image request in most clients.
**Correct pattern:** in `getBrand` (Node AND Deno), `logoUrl` and `postalAddress` return `string | undefined`. Trim the value; if absent, empty, or whitespace-only, return `undefined`. This is an intentional asymmetry with `supportEmail` (which stays `""` for backward compat across many call sites). Documented in `apps/web/lib/email/get-brand.ts`.
**First seen:** 2026-06-01

### G3: Two-adapter drift (ADR-0080)

**Symptom:** mobile/Edge email path type-mismatches or silently drops a field that the web path has (or vice versa).
**Why it happens:** there are two email adapters: Node (`apps/web/lib/email/index.ts` + `get-brand.ts`) and Deno (`supabase/functions/_shared/email.ts` + `get-brand.ts`). They are twins. A change to one (new `SendEmailOptions` field, new `Brand` field) that does not land in the other creates a cross-platform gap.
**Correct pattern:** any change to email-sending semantics or the `Brand` shape lands in BOTH files in the SAME PR. Verify both before committing.
**First seen:** 2026-05 (Fase 2-3)

### G4: GoTrue templates do NOT reuse EmailLayout

**Symptom:** an AI "helpfully" refactors the 4 GoTrue templates to import `EmailLayout` for DRY, breaking the build-time bake.
**Why it happens:** `EmailLayout` is designed for the runtime welcome path. The 4 GoTrue templates are baked to static HTML at build time and only share the tokens from `styles.ts`. This is an accepted, drift-safe deviation (tokens prevent color/radius drift; layout structure is duplicated on purpose).
**Correct pattern:** leave the 4 GoTrue templates structurally independent. Share tokens only. If you want visual parity (e.g., wordmark header), copy the style constant, do not import the component. A full refactor to EmailLayout is a separate, explicitly-authorized follow-up, not a casual DRY pass.
**First seen:** 2026-05 (Fase 3)

### G5: build-auth-templates.sh DB-fallback query is broken (latent)

**Symptom:** when APP_NAME/SUPPORT_EMAIL are not passed as args/env, the script's DB fallback silently produces empty values.
**Why it happens:** the fallback runs `SELECT app_name, support_email FROM get_public_app_settings()`, but that RPC returns generic `key, value, ...` columns, not `app_name`/`support_email` columns. The query errors and is swallowed by `|| true`.
**Correct pattern:** always pass APP_NAME and SUPPORT_EMAIL as args (as `pnpm dev:start` and `/setup-providers` do). If you need to fix the fallback, pivot the key/value rows (`SELECT value FROM get_public_app_settings() WHERE key = 'app_name'`) rather than selecting non-existent columns. Tracked as a follow-up finding, not yet fixed.
**First seen:** 2026-06-01
