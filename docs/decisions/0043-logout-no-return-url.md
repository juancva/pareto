---
ID: ADR-0043
TITLE: Logout Does Not Preserve Return URL
AI_CONTEXT: Load when modifying logout flow, session expiry handling, or return-url redirect logic in proxy.ts
DEPENDENCIES:
  - decisions/0032-proxy-jwt-only-no-db-calls.md
---

# 0043. Logout Does Not Preserve Return URL

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

When a user's session expires, `proxy.ts` redirects to `/login?return-url=/previous-path`, preserving their intended destination so they can resume after re-authenticating. The question: should intentional logout (clicking "Log out") also preserve the return URL, sending the user back to their previous location after logging in again?

## Considered Options

- **Preserve return URL on logout** — After logout, redirect to `/login?return-url=/previous-path`. The next login would return the user (or a different user) to that path.
- **Clean redirect on logout** — After logout, redirect to `/login` with no destination param. The next login follows the default redirect.

## Decision Outcome

**Chosen:** Intentional logout does NOT preserve return URL. The user always lands on `/login` with no `?return-url=` param. Session expiry (handled by `proxy.ts`) continues to preserve the return URL.

### Rationale

Security: on shared devices, preserving the return URL after intentional logout could expose the previous user's navigation context to the next person who logs in. The path itself may reveal sensitive information (e.g., `/admin/users/123`, `/billing/invoices`). The proxy already handles the "come back to where you were" case for expired sessions, which is the scenario where return URL preservation provides genuine UX value.

### Consequences

- Logout always redirects to `/login` (no `?return-url=` param)
- No code changes needed: current behavior is already correct
- Session expiry continues working via `proxy.ts` `?return-url=` flow
- Forks that need "remember last page" across intentional logouts should store the path in `localStorage` instead of URL params (opt-in, not default)
