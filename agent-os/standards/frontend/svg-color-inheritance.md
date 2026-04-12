---
TITLE: SVG Color Inheritance in Next.js
AI_CONTEXT: Load when adding SVG icons or logos that must adapt to Tailwind semantic tokens (text-foreground, text-background, etc.) or dark mode.
DEPENDENCIES:
  - agent-os/standards/frontend/tailwind-design-tokens.md
TECH: [nextjs, react]
---

# SVG Color Inheritance in Next.js

## The Problem: `next/image` is a Replaced Element

CSS "replaced elements" (`<img>`, `<video>`, `<iframe>`) render external content and are isolated from the CSS cascade. **`currentColor` does NOT propagate into them.**

This means:

```tsx
// BROKEN: text-background has zero effect on SVG fill
<span className="text-background">
  <Image src="/logo.svg" />
</span>
```

The SVG renders with its hardcoded `fill` value regardless of the parent's `color`.

**Root cause of bug:** Marketing navbar logo invisible in dark mode. The SVG had `fill="black"` and was loaded via `<Image>` inside a `text-foreground` span. In dark mode, background turned dark but the SVG stayed black.

## The Solution: Inline React SVG Component

Convert the SVG to a React component with `fill="currentColor"`. CSS `color` propagates correctly into inline SVG children.

```tsx
// CORRECT: currentColor inherits from className
const BrandLogo = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 32 32" fill="none">
    <path fill="currentColor" d="..." />
  </svg>
);

// Light mode (text-foreground = dark): logo is dark
// Dark mode (text-foreground = light): logo is light
<span className="text-foreground">
  <BrandLogo className="size-8" />
</span>

// On dark panel (text-background = light against bg-foreground):
<span className="text-background">
  <BrandLogo className="size-8" />
</span>
```

## Migration Steps (SVG file to inline component)

1. Open the `.svg` file
2. Replace ALL `fill="black"` (or any hardcoded color) with `fill="currentColor"`
3. Create a React component that returns the SVG JSX:
   ```tsx
   interface Props {
     className?: string;
   }
   const MyLogo = ({ className }: Props) => (
     <svg className={cn("size-5", className)} viewBox="..." aria-hidden>
       {/* all paths with fill="currentColor" */}
     </svg>
   );
   export { MyLogo };
   ```
4. Delete usages of `<Image src="logo.svg" />` and replace with `<MyLogo />`
5. Remove the static SVG asset if no longer needed elsewhere

## When to Use `next/image` vs Inline SVG

| Use case                                                          | Approach                                                |
| ----------------------------------------------------------------- | ------------------------------------------------------- |
| Logo/icon that adapts to dark mode or theme tokens                | Inline React component                                  |
| Photo, illustration, complex graphic (no color adaptation needed) | `next/image`                                            |
| SVG with a single fixed color that never changes                  | Either (but inline is still preferred for a11y control) |
| SVG loaded from external URL                                      | `next/image` (inline not possible without fetching)     |

## Accessibility

Decorative logos: add `aria-hidden` to the SVG element.  
Meaningful icons: add `aria-label` to the parent `<Link>` or button, not the SVG itself.

## Code paths (Blueprint)

- Inline component: `components/blueprint-logo.tsx`
- Usages: `components/marketing/navbar2.tsx`, `components/marketing/footer7.tsx`, `components/auth-split-layout.tsx`

---

Last Updated: 2026-04-06
