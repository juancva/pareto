# App Store Optimization (ASO) Basics

Maximize organic app discovery through keyword-optimized metadata, conversion-focused screenshots, and review velocity. Store metadata is a product artifact — treat it with the same care as UI copy.

## Keyword Fields by Platform

### iOS (App Store Connect)

| Field | Char limit | Indexed by search? | Notes |
|-------|-----------|-------------------|-------|
| Title | 30 | Yes (highest weight) | Most important field; include primary keyword |
| Subtitle | 30 | Yes | Secondary keyword or value prop |
| Keywords field | 100 | Yes | Comma-separated, no spaces after commas, no repeats from title/subtitle |
| Promotional text | 170 | No | Not indexed; use for campaigns and social proof |
| Description | 4000 | No (for search) | Indexed by App Store editorial; important for Browse |

Keyword strategy: primary keyword in title, secondary in subtitle, long-tail and synonyms in keyword field. Never repeat keywords across fields — wasted character budget.

### Android (Google Play)

| Field | Char limit | Indexed by search? |
|-------|-----------|-------------------|
| Title | 50 | Yes (highest weight) |
| Short description | 80 | Yes |
| Full description | 4000 | Yes |

Android indexes the full description, so include keywords naturally throughout the first 167 characters and across the body.

## Screenshots

First 3 screenshots are shown in search results — they determine tap-through rate. All 6 slots should be filled.

### Required sizes

**iOS:** 6.7" (iPhone 15 Pro Max) + 5.5" (iPhone 8 Plus) — Apple auto-scales for other sizes.
**Android:** Phone + 7" tablet + 10" tablet — separate uploads per form factor.

### Screenshot content strategy

1. Hero benefit (value prop in 5 words max)
2. Core feature 1 (most-used screen)
3. Core feature 2
4. Social proof or differentiator
5-6. Secondary features or onboarding flow

Use device frames + bold headline text overlaid. Match brand colors. Screenshots convert better than app previews (video) for most utility apps.

## A/B Testing

**Google Play:** Native "Store listing experiments" in Play Console — test icon, screenshots, short description (up to 3 variants). Run for minimum 7 days or 1000 impressions per variant.

**iOS:** "Product Page Optimization" in App Store Connect — up to 3 treatment pages for icon, screenshots, preview video. Requires 90 days between tests.

## Review Prompts

Use `expo-store-review` after positive user interactions. Gate behind usage signals to maximize positive review rate.

```ts
import * as StoreReview from 'expo-store-review'

async function requestReviewAfterPositiveAction() {
  if (!(await StoreReview.isAvailableAsync())) return
  // Only prompt once per session and after clear positive signal
  await StoreReview.requestReview()
}
```

Good triggers: task completion milestone, streak achievement, after rating content positively.
Bad triggers: on app launch, on first use, after an error, more than once per 30 days (iOS rate-limits anyway).

## Key Metrics

| Metric | What to optimize |
|--------|-----------------|
| Impressions | Keywords, featuring, ASA |
| CVR (conversion rate) | Screenshots, icon, reviews |
| Download velocity | Campaigns, launch timing |
| Day-1 / Day-7 retention | Onboarding quality |
| Rating | Review prompt placement, product quality |

## SSoT: Store Metadata

All store copy lives in `docs/product/aso-metadata.md`. This file is the source of truth for:
- Current title, subtitle, keywords (iOS)
- Current title, short description, full description (Android)
- Screenshot copy and order rationale
- A/B test results log

Update `aso-metadata.md` with every store submission. Never change metadata directly in App Store Connect / Play Console without updating this file.

## Rules

- Never repeat keywords across iOS title, subtitle, and keyword field (wasted budget)
- Screenshots 1-3 must communicate the value prop, not the UI chrome
- Review prompts fire after positive user actions only, never on app launch
- Store metadata changes require updating `docs/product/aso-metadata.md` first
- Refresh screenshots and description with every major feature release
