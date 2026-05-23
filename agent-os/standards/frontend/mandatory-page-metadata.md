---
name: Mandatory Page Metadata
description: Every Next.js page must export metadata with title, description, and openGraph. Enforced via CI gate.
domain: frontend
tech: [nextjs]
status: accepted
---

# Mandatory Page Metadata

Every `app/**/page.tsx` MUST export a `metadata` object or a `generateMetadata` function.
No exceptions. Silent SEO gaps accumulate silently when metadata is opt-in.

Source: synthesis.md ST-02 (build-new reverse engineering, 2026-05-23).
Brian Casel enforces this without exceptions in his build-new template.

## Required Fields

```tsx
// app/(marketing)/pricing/page.tsx
export const metadata: Metadata = {
  title: "Pricing",                                // max 60 chars
  description: "Simple, transparent pricing...",   // 120-160 chars
  openGraph: {
    title: "Pricing",
    description: "Simple, transparent pricing...",
  },
};
```

| Field | Required | Length limit |
|-------|----------|-------------|
| `title` | YES | <60 chars |
| `description` | YES | 120-160 chars |
| `openGraph.title` | YES | same as title |
| `openGraph.description` | YES | same as description |

## Dynamic Routes

Use `generateMetadata` when the content is data-driven:

```tsx
// app/(app)/portal/account/page.tsx
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Account Settings",
    description: "Manage your account preferences and security settings.",
    openGraph: {
      title: "Account Settings",
      description: "Manage your account preferences and security settings.",
    },
  };
}
```

## Root Layout Base Metadata

Define fallback values in `app/layout.tsx`. Page-level metadata overrides them:

```tsx
// app/layout.tsx
export const metadata: Metadata = {
  title: {
    default: "App Name",
    template: "%s | App Name",
  },
  description: "Default description for pages that do not override.",
};
```

With `template: "%s | App Name"`, page-level `title: "Pricing"` renders as
"Pricing | App Name" in the browser tab automatically.

## CI Gate (ESLint rule)

Add to `apps/web/.eslintrc.json` or `eslint.config.mjs`:

```json
{
  "rules": {
    "@next/next/no-page-custom-font": "error"
  }
}
```

For the metadata enforcement specifically, add a custom lint rule or use the
`eslint-plugin-next` pattern. The simplest CI gate is a grep check in the security job:

```yaml
- name: Check page metadata coverage
  run: |
    PAGES=$(find apps/web/app -name "page.tsx" | grep -v __tests__ | wc -l)
    WITH_META=$(grep -rl "export.*metadata\|generateMetadata" apps/web/app --include="page.tsx" | wc -l)
    echo "Pages: $PAGES | With metadata: $WITH_META"
    if [ "$WITH_META" -lt "$PAGES" ]; then
      echo "ERROR: $((PAGES - WITH_META)) page(s) missing metadata export."
      exit 1
    fi
```

## SSR Validation

Exporting `metadata` does not guarantee it reaches the HTML. Run an SSR smoke test
after deploy to confirm `<title>` and `<meta property="og:title">` appear in the raw HTML.
See also: `global/testing-strategy` SSR Smoke Test tier.

## Rules

- Every `page.tsx` exports `metadata` or `generateMetadata`. No exceptions.
- `title` less than 60 chars. `description` between 120 and 160 chars.
- `openGraph.title` and `openGraph.description` always match their non-OG counterparts.
- Root layout defines `template: "%s | App Name"` for consistent tab titles.
- CI gate fails if any page is missing the metadata export.
- See also: `frontend/seo-basics` for robots, sitemap, canonical URL patterns.
- See also: `frontend/ai-seo-aeo-basics` for llms.txt and AI crawler patterns.
