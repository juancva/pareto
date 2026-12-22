# Email Design Gotchas (this template)

Read before editing email templates or `getBrand`.

### G2: getBrand returns undefined (not "") for logoUrl and postalAddress

**Symptom:** the welcome email shows a broken image icon even when no logo is configured.
**Why it happens:** `EmailLayout` renders `<Img src={logoUrl}>` when `logoUrl` is truthy-checked. If `getBrand` returned `""` (empty string) like it does for `supportEmail`, the layout would emit `<Img src="">`, which is a broken-image request in most clients.
**Correct pattern:** in `getBrand`, `logoUrl` and `postalAddress` return `string | undefined`. Trim the value; if absent, empty, or whitespace-only, return `undefined`. This is an intentional asymmetry with `supportEmail` (which stays `""` for backward compat across many call sites).
**First seen:** 2026-06-01
