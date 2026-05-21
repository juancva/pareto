---
description: "Preserves PUBLIC_FILES vs PUBLIC_ROUTES distinction in proxy.ts. NEVER omit PUBLIC_FILES (exact-match) for SEO files; missing it silently 307s files to /login."
paths: ["apps/web/lib/supabase/proxy.ts", "apps/web/lib/supabase/proxy*.ts"]
standards:
  - supabase/session-proxy-pattern
---

# proxy.ts: PUBLIC_FILES vs PUBLIC_ROUTES

`apps/web/lib/supabase/proxy.ts` has two distinct bypass mechanisms. Confusing them silently breaks SEO.

## The distinction

| Constant | Match type | Purpose |
|---|---|---|
| `PUBLIC_ROUTES` | Prefix match | Auth pages: `/login`, `/sign-up`, etc. |
| `PUBLIC_FILES` | Exact match | SEO files: `/robots.txt`, `/sitemap.xml`, `/manifest.json` |

## NEVER omit PUBLIC_FILES

Missing `PUBLIC_FILES` causes a silent 307 redirect of SEO-critical files to `/login`. The browser follows the redirect; crawlers do not. The symptom is a missing sitemap with no error in logs.

## Inviolable rules

1. `PUBLIC_FILES` uses **exact match** (no leading wildcard, no trailing slash).
2. SEO files (`/robots.txt`, `/sitemap.xml`, `/manifest.json`, `/favicon.ico`) MUST always appear in `PUBLIC_FILES`.
3. When adding new public files (e.g., `/.well-known/apple-app-site-association`), add to `PUBLIC_FILES`, not `PUBLIC_ROUTES`.
4. Never delete existing entries from `PUBLIC_FILES` without confirming the file is permanently removed from the project.

## Reference

- Standard: `agent-os/standards/supabase/session-proxy-pattern.md`
- ADR: `docs/decisions/0048-session-proxy-pattern.md` (if exists)
