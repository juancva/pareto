---
description: "Preserves PUBLIC_FILES vs PUBLIC_ROUTES distinction in proxy.ts. NEVER omit PUBLIC_FILES (exact-match) for SEO files; missing it silently 307s files to /login."
paths:
  [
    "apps/web/lib/supabase/proxy.ts",
    "apps/web/lib/supabase/proxy*.ts",
    "apps/web/lib/auth/routes.ts",
  ]
---

# proxy.ts: PUBLIC_FILES vs PUBLIC_ROUTES

`apps/web/lib/auth/routes.ts` defines the bypass lists and `apps/web/lib/supabase/proxy.ts` applies them. Confusing them silently breaks SEO.

## The distinction

| Constant             | Match type   | Purpose                                                                       |
| -------------------- | ------------ | ----------------------------------------------------------------------------- |
| `PUBLIC_ROUTES`      | Prefix match | Public pages: `/`, `/legal`, marketing. Every child path also becomes public. |
| `PUBLIC_AUTH_ROUTES` | Exact match  | Auth pages: `/login`, `/sign-up`, etc.                                        |
| `PUBLIC_FILES`       | Exact match  | SEO files: `/robots.txt`, `/sitemap.xml`, `/manifest.json`, `/llms.txt`       |

## NEVER omit PUBLIC_FILES

Missing `PUBLIC_FILES` causes a silent 307 redirect of SEO-critical files to `/login`. The browser follows the redirect; crawlers do not. The symptom is a missing sitemap with no error in logs.

## Inviolable rules

1. `PUBLIC_FILES` uses **exact match** (no leading wildcard, no trailing slash).
2. SEO files (`/robots.txt`, `/sitemap.xml`, `/manifest.json`, `/llms.txt`) MUST always appear in `PUBLIC_FILES`.
3. When adding new public files (e.g., `/.well-known/apple-app-site-association`), add to `PUBLIC_FILES`, not `PUBLIC_ROUTES`.
4. Never delete existing entries from `PUBLIC_FILES` without confirming the file is permanently removed from the project.

## Reference

- Standard: the `PROJECT_STANDARDS.md` (`supabase-rpc-rls`)
