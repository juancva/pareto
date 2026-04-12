# Redirect Security

Prevent open redirect vulnerabilities using allowlist validation with URL parsing.

> **Why:** Open redirects are OWASP Top 10 (A10:2021, Server-Side Request Forgery neighbors). CVE-2025-29927 proved middleware can be bypassed entirely, so redirect validation must also happen at the application layer, not only in middleware/proxy.

## The Problem

Any endpoint that redirects users based on a query parameter (e.g., `?return-url=/dashboard`) is a potential open redirect if the value is not validated. Attackers use encoding tricks, protocol-relative URLs (`//evil.com`), and backslash paths to bypass naive string checks.

## Validation Rules (Allowlist Approach)

1. Only allow relative URLs (must start with `/`, must NOT start with `//`)
2. Parse with `new URL(url, 'http://n')` to catch encoding tricks (`%2F%2F`, `%5C`)
3. Verify `parsed.host === 'n'` (confirms no host smuggling via encoded characters)
4. Reject backslash (`\`) paths (directory traversal, host confusion on some servers)
5. Return a safe fallback on any failure (never redirect to the raw input)
6. Never use a blocklist approach (too easy to bypass with encoding variations)

## Reference Implementation

Stack-agnostic, pure validation function with no framework dependency:

```ts
const SAFE_FALLBACK = "/";

/**
 * Validates a redirect URL to prevent open redirect attacks.
 * Returns the URL if safe, or a fallback if not.
 */
function validateRedirectUrl(url: string, fallback = SAFE_FALLBACK): string {
  // Guard: must be a non-empty string
  if (!url || typeof url !== "string") return fallback;

  // Guard: must start with single slash, not double
  if (!url.startsWith("/") || url.startsWith("//")) return fallback;

  // Guard: reject backslash (traversal, host confusion)
  if (url.includes("\\")) return fallback;

  // Parse to catch encoding tricks (%2F%2F, %5C, etc.)
  try {
    const parsed = new URL(url, "http://n");
    if (parsed.host !== "n") return fallback;
  } catch {
    return fallback;
  }

  return url;
}
```

### Usage Example

```ts
// In a login handler or auth callback:
const returnUrl = validateRedirectUrl(searchParams.get("return-url") ?? "/", "/dashboard");
redirect(returnUrl);
```

## What NOT to Do

```ts
// BAD: blocklist approach (easy to bypass with encoding)
if (!url.includes("evil.com")) redirect(url);

// BAD: string-only check without URL parser
if (url.startsWith("/")) redirect(url); // fails on "//evil.com"

// BAD: trusting Referer header for redirect target
const target = req.headers.get("Referer") ?? "/";
redirect(target); // attacker controls Referer

// BAD: checking after redirect (too late)
redirect(url);
if (!isSafe(url)) {
  /* never reached */
}
```

## Stack Note

This standard is stack-agnostic. The `validateRedirectUrl` function is pure (no framework dependency). It works in Next.js Server Actions, Express handlers, Edge Functions, or any JavaScript/TypeScript runtime. Adapt to your project's import conventions.

## Rules

- **Validate all redirect targets from user input** (query params, form fields, headers) before redirecting
- **Allowlist approach only** (relative URLs starting with `/`). Never blocklist known-bad domains
- **Always parse with URL constructor** to catch encoding tricks. String checks alone are insufficient
- **Reject `//` prefix and backslash** paths explicitly before parsing
- **Return a safe fallback on any failure**, never redirect to unvalidated input
- **Validate at the application layer**, not only in middleware/proxy (middleware can be bypassed)
- **Use `kebab-case` for redirect query param keys** (e.g., `return-url`, not `returnUrl` or `redirect_to`). See `naming-conventions`
- See also: `security-first` for the 3-layer security model
- See also: `cookie-security` for auth token storage that prevents session hijacking post-redirect
- See also: `server-actions-security` for validating redirects in Server Actions
