---
name: Semantic HTML Base Styling
description: Use @layer base to auto-style semantic HTML elements (h1-h6, p, a, label) without requiring utility classes on every usage.
domain: frontend
tech: [nextjs, tailwind, css]
status: accepted
---

# Semantic HTML Base Styling

Semantic elements (`h1-h6`, `p`, `a`, `label`, `ul`, `ol`, `blockquote`) should receive
automatic font-size, color, and weight without requiring utility classes at every usage site.

Without this pattern, every rich-text area (blog post, help article, legal page) requires
either a `prose` class from `@tailwindcss/typography` or manual utility classes on each
element. Both approaches add coupling between content and layout.

Source: synthesis.md DS-01 / ST-07 (build-new reverse engineering, 2026-05-23).
Pattern observed in build-new `app/frontend/styles/design-system.css`.

## Pattern

Define tokens in `@theme`, then apply automatic element styles in `@layer base`:

```css
/* apps/web/app/globals.css */

@layer base {
  h1 {
    @apply text-4xl font-bold tracking-tight text-foreground;
  }
  h2 {
    @apply text-3xl font-semibold tracking-tight text-foreground;
  }
  h3 {
    @apply text-2xl font-semibold text-foreground;
  }
  h4 {
    @apply text-xl font-semibold text-foreground;
  }
  h5 {
    @apply text-lg font-medium text-foreground;
  }
  h6 {
    @apply text-base font-medium text-foreground;
  }
  /* `p` intentionally NOT in base; see "<p> is intentionally omitted" below. */
  a:not([class]) {
    @apply text-primary underline-offset-4 hover:underline;
  }
  label {
    @apply text-sm font-medium text-foreground;
  }
  ul:not([class]),
  ol:not([class]) {
    @apply ml-6 space-y-1;
  }
  ul:not([class]) {
    @apply list-disc;
  }
  ol:not([class]) {
    @apply list-decimal;
  }
  blockquote {
    @apply border-l-2 border-border pl-6 italic text-muted-foreground;
  }
}
```

## Scope with :not([class])

The `:not([class])` selector scopes base styles to elements without explicit utility classes.
For most elements you do NOT need it: Tailwind's @layer cascade gives utilities the win
per-property, so a `<h2 className="text-lg">` keeps `text-lg` (utility) while still
inheriting weight / tracking / color from the base block.

Use `:not([class])` ONLY for BEHAVIOR-changing defaults that would be a real regression
if applied to elements with explicit classes:

- `a:not([class])` (underline + primary color: nav links and icon buttons have explicit class)
- `ul:not([class])`, `ol:not([class])` (list-style + indent: custom lists override layout)

For `h1-h6`, `label`, `blockquote`: skip `:not([class])`. Utility overrides are sufficient.

## `<p>` is intentionally omitted

This implementation does NOT add a base style for `<p>` in `globals.css`. Naked `<p>`
appears today inside Radix `TooltipContent` (dark bg, `text-xs`); applying `leading-7`
and `text-foreground` there would invert contrast and inflate row height. Long-form
copy that needs paragraph styling should opt in via:

- `@tailwindcss/typography` `prose` class on the wrapping article (preferred for MDX,
  legal pages, blog posts)
- Explicit `className="leading-7"` on the `<p>` where the content owner wants it

If naked `<p>` becomes the dominant case for content pages later, add it to the base
block AND migrate consumers that depend on the tooltip-text behavior (search the
codebase for `<p>{` inside `<TooltipContent>` before flipping the rule).

## Where to Apply This Pattern

Apply base styles for these use cases:

| Use case | Apply base styles? |
|----------|-------------------|
| Marketing page content (hero text, sections) | YES |
| Blog post / MDX content | YES |
| Terms of service / privacy policy | YES |
| Help documentation | YES |
| Admin UI table headers | NO (use component utilities) |
| Form labels from shadcn components | NO (component handles it) |
| Navigation links | NO (always has explicit class) |

## Integration with `@tailwindcss/typography`

This pattern complements (not replaces) the `prose` plugin. Use `@layer base` for
standalone elements outside long-form content. Use `prose` for MDX article bodies
where you want full typography defaults including `code`, `pre`, `table`, and `figure`.

```tsx
// MDX article: use prose
<article className="prose prose-neutral max-w-none dark:prose-invert">
  {children}
</article>

// Marketing section: use base styles (no class needed)
<section>
  <h2>Why Pareto</h2>
  <p>Build and ship faster with our opinionated starter.</p>
</section>
```

## Rules

- Define base element styles in `@layer base` in `globals.css`, not in component files.
- Use semantic tokens only (`text-foreground`, `text-muted-foreground`, `text-primary`). Never hardcode colors.
- Use `:not([class])` on `a`, `ul`, `ol` to prevent override of intentional component classes.
- Do not apply base styles to elements that are always wrapped in a shadcn component.
- `@layer base` applies below `@layer components` and above `@layer utilities` in Tailwind's cascade.
- See also: `frontend/tailwind-design-tokens` for the token system.
- See also: `frontend/tailwind-layer-components` for `@layer components` patterns.
- See also: `frontend/typography-spacing-system` for the token reference (text-4xl / font-bold values) applied automatically by the base layer.
