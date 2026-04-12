---
ID: ADR-0048
TITLE: Cookie Consent with PostHog Gating
AI_CONTEXT: Load when implementing analytics tracking, cookie consent, or GDPR/CCPA compliance features
DEPENDENCIES: ["decisions/0022-posthog-optional-db-logging-default.md"]
TECH: ["nextjs", "posthog"]
STATUS: Accepted
DATE: 2026-03-30
---

# ADR-0048: Cookie Consent with PostHog Gating

## Status

Accepted

## Context

Blueprint needs GDPR/CCPA compliance before forks ship to users. Analytics (PostHog) must not initialize until the user explicitly grants consent. The consent decision must persist across page loads and sync across browser tabs.

## Decision

Implement a `lib/consent/` module with `localStorage` persistence and a `CookieConsentBanner` component that gates PostHog initialization.

### Architecture

**Consent storage:** `localStorage` key `blueprint-cookie-consent` with values `granted` | `denied`. Wrapped in try/catch for SSR and private-browsing compatibility.

**Cross-tab sync:** `window.addEventListener("storage", ...)` in `subscribeToConsentChanges()`. Handles `e.key === null` (fired by `localStorage.clear()`).

**PostHog lifecycle:**

- On mount: check consent before calling `posthog.init()`
- Same-tab grant: `CONSENT_GRANTED_EVENT` (CustomEvent) dispatched by banner
- Cross-tab grant/revoke: StorageEvent via `subscribeToConsentChanges()`
- Revoke: `posthog.reset()` then `posthog.opt_out_capturing()` (reset must come first to avoid clearing opt-out cookie)
- Re-grant after revoke: `posthog.opt_in_capturing()` + `posthog.register({ environment })` (re-register super properties lost by reset)
- Double-init guard: `initedRef` (useRef) prevents calling `posthog.init()` twice

**Banner placement:** Inside `<ThemeProvider>` to inherit correct theme tokens, after `<NuqsAdapter>` children.

## Consequences

- PostHog never fires for users who decline or have not yet responded
- Consent decision survives page refresh and syncs across tabs in the same browser
- Forks that need DB-backed consent (audit trail for regulated industries) should replace `lib/consent/index.ts` with an RPC-backed implementation; the `PostHogProvider` interface stays the same
- `aria-live="polite"` was intentionally omitted from the banner: it is ineffective on conditionally rendered elements. `role="dialog"` provides sufficient a11y semantics.

## Alternatives Considered

- **React Context for consent state:** Rejected. localStorage is the SSoT; syncing to Context adds complexity with no benefit for this use case.
- **Supabase user_preferences table:** Appropriate for logged-in users who need cross-device sync. Deferred to forks that require it.
- **Third-party consent libraries (cookiebot, osano):** Overkill for a boilerplate; adds vendor dependency. Roll-your-own is ~100 lines.
