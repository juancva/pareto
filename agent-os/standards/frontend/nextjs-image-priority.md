# Next.js Image Priority on Above-the-Fold

MANDATORY policy: the first `<Image>` above the fold in every marketing or public-route page MUST set `priority`. Without it, Next.js defers preload and LCP regresses 1-2s on mid-range mobile.

This standard defines the rule. Implementation enforcement at edit time: `~/.claude/rules/a11y-enforcement.md` (a11y axis) does NOT cover this; create a complementary write-time check via `~/.claude/rules/nextjs-image-priority.md` (planned).

## Rules

1. The FIRST `<Image>` above the fold on any marketing, landing, or public-facing route MUST have `priority` prop set.
2. Logo grids in hero sections: ALL 4-6 logos count as above the fold on desktop. Each MUST have `priority`.
3. Hero background images that are CSS `background-image` cannot be preloaded by Next.js Image; consider converting to `<Image fill />` if LCP impact is measurable.
4. The `sizes` prop is required when `width`/`height` are auto-sized via Tailwind classes (`h-6 w-auto`). Without `sizes`, the browser assumes 100vw and downloads larger variants than needed.
5. Server Components render the page; `priority` is set at JSX write time, not via prop drilling from client state.

## Why this exists

Without `priority`, Next.js Image defers via `loading="lazy"` (default). The hero image is discovered after CSSOM construction + IntersectionObserver fires, adding 1-2s to LCP on cold start.

Slice 6 review (2026-05-22) caught 4 hero logos in `hero10.tsx` without `priority`. CLAUDE.md L133 cited this standard but the file did not exist. This codifies the gap.

## Code examples

```tsx
// BAD: no priority, no sizes
<Image src="/marketing/logos/vercel.svg" alt="Vercel" width={100} height={20}
  className="h-5 w-auto" />

// GOOD: above-fold with priority + sizes hint
<Image src="/marketing/logos/vercel.svg" alt="Vercel" width={100} height={20}
  priority
  sizes="100px"
  className="h-5 w-auto" />
```

## Skip when

- Image is below the fold (most cards, list items, footer logos, gallery items)
- Image is auto-loaded via `loading="lazy"` AND CWV monitoring shows no LCP impact
- Image is decorative `aria-hidden="true"` + `alt=""` AND small enough that lazy load is acceptable

## Verification

`pnpm dlx @next/bundle-analyzer` or Chrome DevTools Performance tab > LCP element. Above-fold images should appear in the "Largest Contentful Paint" event without a "lazy" warning.

## Related

- ADR-0070 (marketing navbar sticky + scroll patterns)
- `agent-os/standards/frontend/marketing-image-cwv.md` (sister: CWV bundle for marketing images)
- `agent-os/standards/frontend/marketing-layout-rhythm.md` (sibling: layout patterns)
- `~/.claude/rules/a11y-enforcement.md` (image alt requirements, complementary)
