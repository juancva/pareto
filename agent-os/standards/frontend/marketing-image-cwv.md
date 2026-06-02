# Marketing Image CWV Bundle

MANDATORY policy for marketing routes: hero/above-fold images carry a 3-prop minimum (`priority` + explicit `width`/`height` + `sizes` hint) to guarantee LCP < 2.5s and CLS = 0 on mid-tier mobile.

This bundles the slice 6 LCP fix (S6-D01/F02/PERF-S6-001) into one canonical reference. The narrower rule `frontend/nextjs-image-priority.md` is the SSoT for the priority requirement; this standard is the marketing-context bundle.

## Rules

1. **Priority + `sizes` on first above-fold Image**: the full priority and `sizes` contract lives in `nextjs-image-priority.md` (SSoT, not restated here).
2. **Explicit `width` + `height`**: prevents CLS. Even SVG logos need width/height matching their intrinsic ratio. (This is the CLS dimension this bundle adds on top of the priority rule.)
3. **Format**: prefer WebP/AVIF for raster (Next.js Image auto-optimizes). SVG for logos/icons.
4. **No CSS `background-image` for above-fold critical content**: cannot be preloaded by Next.js. If hero needs a background, use `<Image fill priority>` + `object-cover`.
5. **Decorative images**: `alt=""` AND `aria-hidden="true"` AND `loading="lazy"` (Next.js default). Skip `priority`.

## Why this exists

Slice 6 performance review (PERF-S6-001 + S6-D01 + S6-F02 — flagged by 3 reviewers concurrently) found `hero10.tsx` shipped 4 hero logos with NO `priority`, NO `sizes` hint. Expected LCP impact: +1.2-2s on mobile mid-tier. Without the bundle, forks inherit the same CWV regression on every landing page they ship.

## Code examples

```tsx
// BAD: no priority, no sizes, depends on lazy load + 100vw assumption
<Image src="/marketing/logos/vercel.svg" alt="Vercel"
  width={100} height={20}
  className="h-5 w-auto" />

// GOOD (above-fold logo grid)
<Image src="/marketing/logos/vercel.svg" alt="Vercel"
  width={100} height={20}
  priority
  sizes="100px"
  className="h-5 w-auto" />

// GOOD (hero background as Image, not CSS background)
<div className="relative">
  <Image src="/hero-bg.webp" alt=""
    fill priority sizes="100vw"
    className="object-cover -z-10" />
  <h1>Hero text</h1>
</div>
```

## Verification

`pnpm build && pnpm start` then open Chrome DevTools > Lighthouse > Mobile profile. LCP element should be marked "preload: high" without "lazy" warning. Run on every marketing change.

## Skip when

- Image is below the fold (footer logos, gallery items, list thumbnails)
- Image is in a never-public route (admin, portal, auth screens — handled by other standards)

## Related

- `agent-os/standards/frontend/nextjs-image-priority.md` (SSoT priority rule, narrower)
- `agent-os/standards/frontend/marketing-layout-rhythm.md` (sister: layout patterns)
- `agent-os/standards/frontend/web-vitals-budgets.md` (numerical CWV thresholds, if exists)
- ADR-0070 (marketing navbar sticky)
