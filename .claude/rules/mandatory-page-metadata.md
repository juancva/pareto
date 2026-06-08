---
description: "Every page.tsx under apps/*/app/ MUST export metadata (title, description, openGraph). Missing metadata is a silent SEO gap CI does not catch."
paths: ["apps/*/app/**/page.tsx"]
standards:
  - frontend/mandatory-page-metadata
---

# Mandatory Page Metadata

Every `page.tsx` under `apps/*/app/` MUST export a `metadata` object (or `generateMetadata` function). Missing metadata causes silent SEO gaps that CI does not catch unless this rule is active.

## Trigger

You are creating or editing a file that matches `apps/*/app/**/page.tsx`.

## Required minimum

```typescript
export const metadata: Metadata = {
  title: "Page Title",               // < 60 chars
  description: "Brief description.", // 120-160 chars
  openGraph: {
    title: "Page Title",
    description: "Brief description.",
  },
};
```

Or, for dynamic pages:

```typescript
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return {
    title: "...",
    description: "...",
    openGraph: { title: "...", description: "..." },
  };
}
```

## Length limits (hard)

| Field | Limit |
|-------|-------|
| `title` | < 60 chars |
| `description` | 120-160 chars |
| `openGraph.title` | < 60 chars |
| `openGraph.description` | 120-160 chars |

Exceeding these limits does not break the build but silently truncates in search results and link previews.

## When a page.tsx is created or edited WITHOUT a metadata export

Surface:

```
[metadata: should-fix] apps/.../page.tsx has no metadata export.
Every page requires title, description, and openGraph fields.
Add:

  import type { Metadata } from "next";

  export const metadata: Metadata = {
    title: "",
    description: "",
    openGraph: { title: "", description: "" },
  };
```

## Layout-level metadata does NOT satisfy this rule

`apps/*/app/layout.tsx` may set default metadata. That default does NOT satisfy the per-page requirement: each page must declare its own metadata so it is not accidentally overridden or left as a generic title.

Exception: pages under `(auth)` group (login, sign-up, callback, confirm, error) inherit layout metadata and are exempt. Public-facing and app pages are NOT exempt.

## Skip when

- File is `layout.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`, or `route.ts`
- Page is inside the `(auth)` route group (`apps/*/app/(auth)/**`)
- User explicitly says "skip metadata" for this page

## SSoT standard

`agent-os/standards/frontend/mandatory-page-metadata.md`

## Why this matters

Build-new (Brian Casel) enforces metadata on every page as a non-negotiable gate. Pareto's per-route opt-in allows pages to ship without metadata. AI crawlers (Claude, GPT, Perplexity) and search engines read raw HTML: a missing `<title>` is permanent until fixed and deployed.
