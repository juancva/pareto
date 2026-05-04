---
TITLE: Phase 3 Pre-Deepening Performance Baseline
AI_CONTEXT: Lightweight build-size snapshot captured before Phase 3 architecture deepening. Use as regression marker in Phase 6C; full Lighthouse run runs at Fase 6 close. Baseline date 2026-05-03.
DEPENDENCIES:
  - 2026-05-03-architecture-baseline.md
TECH:
  - nextjs
  - tooling
---

# Phase 3 Pre-Deepening Performance Baseline (2026-05-03)

## Why this is lightweight

Full Lighthouse via `/web-qa` is deferred to Fase 6C (regression check). Phase 3 deepening primarily reshapes module boundaries and barrel exports; CWV impact is bounded by bundle composition, which is captured here. Build-time bundle sizes are deterministic enough to anchor the regression delta target ("≤ +5% bundle, no LCP/CLS regression" per plan §6C).

## Build snapshot

Source: `pnpm build` on commit `30c4ad9` (dev branch, 2026-05-03 19:30 local).

| Artefacto | Tamaño |
|-----------|--------|
| `.next/static` (client bundles + assets + chunks) | **4.2 MB** |
| `.next/server` (RSC + serverless functions) | 46 MB |
| Total app build (`turbo run build` wall time) | ~18.85 s |

### Top static chunks (≥100 KB raw, pre-gzip)

| Chunk | Raw size |
|-------|----------|
| `static/chunks/11b651uoti3z8.js` | 764 KB |
| `static/chunks/10nqubnlqcwu3.js` | 264 KB |
| `static/chunks/0do.s498rf-uv.js` | 232 KB |
| `static/chunks/0odptf_-irrlj.js` | 224 KB |
| `static/chunks/0t~gokawpkemw.js` | 200 KB |
| `static/chunks/02c-25nolmjjn.css` | 188 KB |
| `static/chunks/0gnp7yzd5brv1.js` | 172 KB |
| `static/chunks/0go3biyq16~5-.js` | 132 KB |
| `static/chunks/03~yq9q893hmn.js` | 112 KB |
| `static/chunks/18cilrg3kkkfk.js` | 108 KB |

The 764 KB top chunk is the framework + app shell; chunk hashes rotate per build. Use the aggregate `static` total (4.2 MB) as the comparison anchor instead of individual hashes.

## Routes inventory at baseline

35 routes total. 11 static (`○`) including marketing, login, sign-up, forgot-password, sitemap.xml, robots.txt, OG/Twitter images. 24 dynamic (`ƒ`) including portal, admin, AI chat, callbacks, legal slug. Proxy middleware emits 1 dynamic edge.

## Comparison protocol (Phase 6C)

At Phase 6 close:

```bash
pnpm build > /tmp/post-phase3-build.log 2>&1
du -sh apps/web/.next/static apps/web/.next/server
du -sh apps/web/.next/static/chunks/* | sort -rh | head -10
```

Targets:

- `static` total ≤ 4.41 MB (≤ +5% delta from 4.2 MB)
- `server` total ≤ 48.3 MB (≤ +5% delta from 46 MB)
- Build wall time within ±10% (Turborepo cache may cause swings; rebuild with `--force` for honest comparison)
- Top-10 chunk sizes: no single new chunk above 800 KB unless justified by a new feature (Phase 3 is reshape, not feature)

If `static` regresses by >5% post-deepening, run `next-bundle-analyzer` on a force-rebuild to identify the culprit before declaring Phase 3 done.

## Lighthouse defer rationale

Bundle size is the necessary signal during Phase 3 because:

1. Deepening collapses near-clones (S1 realtime family, S4 lib/auth) — net code reduction is the expected delta.
2. Cross-package re-carve (S2, S6, S7) moves files but should not add new runtime work.
3. CWV (LCP, CLS, TTFB) are dominated by hydration boundaries and image optimization, neither of which Phase 3 touches.

Full Lighthouse waits for Phase 6 where it doubles as the convergence gate.

## Smoke check

`pnpm build` exits 0. No build warnings flagged in this run. Test suite + lint not part of perf baseline (covered by other baselines in this folder).
