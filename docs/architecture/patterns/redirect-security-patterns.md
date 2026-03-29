---
TITLE: Redirect Security Patterns
AI_CONTEXT: Load when implementing or reviewing redirect logic, return-URL handling, or route protection.
DEPENDENCIES:
  - ../../features/auth/password-auth.md
TECH: [nextjs, supabase]
---

# Redirect Security Patterns

## Threat: Open Redirect (OWASP Unvalidated Redirects)

Accepting user-supplied redirect URLs without validation lets attackers craft links that redirect victims to malicious sites after login. OWASP classifies this as a common web vulnerability.

## CVE-2025-29927: Next.js Middleware Bypass

In March 2025, CVE-2025-29927 (CVSS 9.1) disclosed that attackers could bypass Next.js middleware by sending a crafted `x-middleware-subrequest` header. Fixed in Next.js 15.2.3+. Architectural implication: middleware/proxy is a UX convenience layer for session refresh and route protection, not a security boundary. Validate redirects at the application layer too.

## Our Approach

All redirect validation uses `validateRedirectUrl` from `lib/auth/redirect.ts` (SSoT). This function:

1. Parses the URL and rejects absolute URLs pointing to external hosts
2. Rejects protocol-relative URLs (`//evil.com`)
3. Allows only relative paths starting with `/`
4. Returns the validated path or `null` (caller provides a safe fallback)

Every auth form and the confirm route call this function before redirecting. No component constructs a redirect URL without validation.

## References

- OWASP Unvalidated Redirects and Forwards Cheat Sheet
- CVE-2025-29927: https://github.com/advisories/GHSA-f82v-jwr5-cjfg
- ADR-0039 (portal routing) for proxy.ts redirect logic
