---
ID: ADR-0041
TITLE: URL-Parser-Based Redirect Validation (No Blocklist)
AI_CONTEXT: Load when modifying redirect logic, auth callback flows, return-url handling, or adding new post-auth destinations
DEPENDENCIES:
  - decisions/0039-app-shell-dashboard-01-portal-routing.md
---

# 0041. URL-Parser-Based Redirect Validation (No Blocklist)

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

Auth flows redirect users after login, sign-up, and email confirmation. The previous implementation used string-only checks (`startsWith("/")` and `!startsWith("//")`) which can be bypassed with URL encoding attacks (`%2F%2F`). CVE-2025-29927 demonstrated that Next.js middleware can be bypassed entirely, reinforcing that redirect validation must happen at the application layer, not just in proxy/middleware.

## Considered Options

- **String-based checks (previous approach)** -- simple `startsWith` guards that check for `/` and reject `//`. Fast but vulnerable to encoding tricks and backslash smuggling.
- **URL-parser-based allowlist (chosen)** -- parse with `new URL()` to normalize encoding, then verify the result is a same-origin relative path. OWASP-aligned.
- **Domain blocklist** -- maintain a list of known malicious domains and reject redirects to them. Fragile: attackers register new domains constantly.

## Decision Outcome

**Chosen:** URL-parser-based allowlist via a single SSoT function (`validateRedirectUrl` in `lib/auth/redirect.ts`) that:

1. Only allows relative URLs (starts with `/`, not `//`)
2. Parses with `new URL()` to catch encoding tricks
3. Verifies `parsed.host` matches the dummy base (no host smuggling)
4. Rejects backslash paths (`\`)
5. Returns a safe fallback on any failure

Uses an allowlist approach (relative URLs only), never a blocklist. OWASP-aligned.

URL param keys use kebab-case (`?return-url=` instead of `?returnUrl=`) with backward compatibility fallback for cached URLs.

### Consequences

- **SSoT:** one function, all consumers (login, sign-up, confirm route)
- **Stack-agnostic:** pure function with no framework dependency, easy to unit test
- **Centralized fallback:** `DEFAULT_AUTHENTICATED_ROUTE` constant centralizes the post-auth destination (easy to change for ADR-0039 portal migration)
- **Breaking change:** `?returnUrl=` renamed to `?return-url=` (compat fallback included, safe to remove after one release cycle)
- **Defense in depth:** validation at the application layer works regardless of proxy/middleware bypass vulnerabilities
