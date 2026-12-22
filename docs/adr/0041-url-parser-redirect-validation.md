# ADR-0041: Redirect targets are parsed, not matched against a blocklist

Accepted, 2026-03-29.

## Context

Checking that a target starts with `/` and not `//` can be bypassed with encoding. Next.js middleware can be
bypassed too (CVE-2025-29927), so the check must live in the application.

## Decision

`validateRedirectUrl` in `apps/web/lib/auth/redirect.ts` is the only validator. It accepts relative URLs only,
parses them with `new URL()`, verifies the host did not change, rejects backslashes, and returns a safe default
otherwise. The parameter is `return-url`.

## Consequences

- Login, sign-up, callback and confirm share one function. Do not add a second check elsewhere.
