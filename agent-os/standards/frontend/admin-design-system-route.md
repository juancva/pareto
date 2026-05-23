---
name: Admin Design System Route
description: Internal /admin/design-system route that renders a live grid of components, tokens, and typography without requiring a separate Storybook deployment.
domain: frontend
tech: [nextjs, tailwind, shadcn]
status: accepted
---

# Admin Design System Route

An internal `/admin/design-system` route renders all UI components, design tokens, and
typography specimens in a single live page. This replaces the need for a separate Storybook
deployment for iteration feedback during active design system work.

Source: synthesis.md ST-04 (build-new reverse engineering, 2026-05-23).
Pattern observed in build-new `app/javascript/pages/admin/design-system.tsx`.

## Why a Live Route Over Storybook

| Criterion | /admin/design-system | Storybook |
|-----------|---------------------|-----------|
| Setup cost | Low (one page.tsx) | High (separate build, deploy) |
| Hot reload | Same as the app | Separate dev server |
| Theming fidelity | Exact (real tokens) | Exact (real tokens) |
| Auth protection | Route group guard | Separate access control |
| CI integration | None needed | Optional deploy |
| Team collaboration | URL-shareable | URL-shareable (if deployed) |

Use Storybook when you need: isolated story isolation, accessibility addon testing,
design tool integrations (Figma plugin), or published component documentation.
For internal iteration feedback, the live route is faster.

## Route Location

```
apps/web/app/(app)/admin/design-system/page.tsx
```

The `(app)` route group applies the authenticated sidebar layout automatically.
The route is admin-only: add to the admin sidebar nav or access directly by URL.

## Page Structure

```tsx
// apps/web/app/(app)/admin/design-system/page.tsx
import type { Metadata } from "next";
import { DesignSystemShowcase } from "@/components/admin/design-system-showcase";

export const metadata: Metadata = {
  title: "Design System",
  description: "Live component and token reference for the design system.",
};

export default function DesignSystemPage() {
  return (
    <div className="space-y-12 py-8">
      <header>
        <h1>Design System</h1>
        <p className="text-muted-foreground">
          Live reference. Reflects exact tokens and components shipped in production.
        </p>
      </header>
      <DesignSystemShowcase />
    </div>
  );
}
```

## Showcase Component Structure

Organize the showcase into sections. Each section isolates one concern:

```tsx
// apps/web/components/admin/design-system-showcase.tsx
"use client";

export function DesignSystemShowcase() {
  return (
    <div className="space-y-16">
      <ColorTokens />
      <TypographySpecimen />
      <ButtonVariants />
      <FormElements />
      <AlertVariants />
      <BadgeVariants />
      <CardVariants />
    </div>
  );
}
```

### Color Tokens Section

```tsx
function ColorTokens() {
  const tokens = [
    "background", "foreground", "card", "card-foreground",
    "primary", "primary-foreground", "secondary", "secondary-foreground",
    "muted", "muted-foreground", "accent", "accent-foreground",
    "destructive", "border", "input", "ring",
  ];
  return (
    <section>
      <h2>Color Tokens</h2>
      <div className="grid grid-cols-4 gap-4 mt-4">
        {tokens.map((token) => (
          <div key={token} className="space-y-2">
            <div
              className="h-16 rounded-md border"
              style={{ backgroundColor: `hsl(var(--${token}))` }}
            />
            <p className="text-xs font-mono text-muted-foreground">{token}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
```

### Typography Specimen Section

```tsx
function TypographySpecimen() {
  return (
    <section>
      <h2>Typography</h2>
      <div className="space-y-4 mt-4">
        <h1>Heading 1 (h1)</h1>
        <h2>Heading 2 (h2)</h2>
        <h3>Heading 3 (h3)</h3>
        <h4>Heading 4 (h4)</h4>
        <p>Body text (p). The quick brown fox jumps over the lazy dog.</p>
        <p className="text-sm text-muted-foreground">
          Muted body (text-sm text-muted-foreground).
        </p>
        <p className="text-xs font-mono">Monospace (text-xs font-mono). code sample</p>
      </div>
    </section>
  );
}
```

## Access Control

The route lives under `(app)/admin/` which is protected by the sidebar layout's auth
middleware. No additional access control is needed beyond the existing admin role check.

If the project does not yet have admin role gating on the route group, add it:

```ts
// apps/web/lib/supabase/proxy.ts (or middleware.ts)
// Ensure /admin/* routes require admin app_role
```

## Rules

- The design system route MUST use real design tokens, not hardcoded values.
- Each component section shows all variants (default, hover, disabled, destructive).
- The page is accessible only to admin-role users (protected by the route group).
- The route does NOT replace unit tests or E2E tests for component behavior.
- Keep the showcase component in `components/admin/`, not in `app/` (reusable for other admin consumers).
- See also: `frontend/design-first-workflow` for the full UI development workflow.
- See also: `frontend/tailwind-design-tokens` for the token system the showcase references.
- See also: `frontend/semantic-html-base-styling` for base typography the specimen verifies.
