# Visual Regression Testing

Catch unintended UI changes by comparing screenshots against approved baselines.

Visual regression testing takes a screenshot of your UI, saves it as a "baseline," and on every subsequent run compares the new screenshot pixel-by-pixel against that baseline. If pixels differ beyond a threshold, the test fails. This catches layout breaks, color changes, missing elements, and styling regressions that unit tests cannot detect.

## When to Invest

Not every project needs automated visual regression. Use this decision tree.

```
Does the project have a stable UI? (past prototype/MVP stage)
|
+-- No --> Skip. UI is changing too fast; baselines will churn.
|
+-- Yes --> Does the change touch shared/foundational UI?
    |
    +-- No (backend, API, config) --> Skip. No UI to regress.
    |
    +-- Yes --> Are there 3+ pages/components reusing the same design tokens?
        |
        +-- No --> Manual QA is sufficient.
        |           Use /visual-qa (3 viewports + dark mode) or
        |           agent-browser screenshots for quick checks.
        |
        +-- Yes --> Is Playwright configured in the project?
            |
            +-- No --> Use agent-browser diff screenshot --baseline
            |           (lightweight, no test framework needed).
            |           Plan Playwright setup for long-term CI gates.
            |
            +-- Yes --> Invest in automated visual regression
                        with Playwright toHaveScreenshot().
```

**Activation criteria (all three must be true):**
1. The project has a stable design system (tokens, components, theme)
2. The change touches shared UI (layouts, navigation, design tokens, typography)
3. There are 3+ distinct pages or component variants to protect

**Skip when:** prototyping, backend-only changes, single-use landing pages, or pre-design-system projects.

## Tool Selection by Stack

| Stack | Tool | Why | Baseline storage |
|-------|------|-----|-----------------|
| Next.js / React (Vite) | Playwright `toHaveScreenshot()` | Native, cross-browser, CI-ready, threshold config | `tests/e2e/__screenshots__/` (committed) |
| Flutter | `matchesGoldenFile()` (built-in) | No extra dependency. See project-level `flutter/testing-strategy.md` | `test/goldens/` (committed) |
| Bubble.io | N/A | No control over rendering pipeline | N/A |
| Any stack (quick checks) | `agent-browser diff screenshot` | Lightweight, no test framework needed | Manual comparison |
| Any stack (pre-ship QA) | `/visual-qa` skill | 3 viewports + dark mode, uses `claude --chrome` | Screenshots in `/tmp` |

## Playwright Visual Regression Setup

### BAD: No animation control, no threshold, OS-dependent baselines

```ts
// Generates flaky tests that fail on every CI run
test('homepage', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveScreenshot();
});
```

Problems: animations cause pixel drift, default threshold is too strict, baselines generated on macOS fail on Linux CI.

### GOOD: Stable, CI-ready visual regression

```ts
// playwright.config.ts
export default defineConfig({
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01,    // 1% pixel tolerance
      animations: 'disabled',     // Freeze all CSS/JS animations
      caret: 'hide',              // Hide blinking cursor
    },
  },
  projects: [
    {
      name: 'visual-desktop',
      use: { viewport: { width: 1280, height: 720 } },
    },
    {
      name: 'visual-mobile',
      use: { viewport: { width: 375, height: 812 } },
    },
  ],
});
```

```ts
// tests/e2e/visual/dashboard.spec.ts
test('dashboard layout matches baseline', async ({ page }) => {
  await page.goto('/protected/dashboard');
  await page.waitForLoadState('networkidle');

  // Mask dynamic content that changes between runs
  await expect(page).toHaveScreenshot('dashboard.png', {
    mask: [
      page.locator('[data-testid="timestamp"]'),
      page.locator('[data-testid="avatar"]'),
    ],
  });
});
```

### Dark Mode Testing

Capture both themes as separate baselines when the project uses `next-themes` or any theme switcher.

```ts
// playwright.config.ts (add dark mode project)
{
  name: 'visual-dark',
  use: {
    viewport: { width: 1280, height: 720 },
    colorScheme: 'dark',
  },
},
```

### Updating Baselines

```bash
# Regenerate all baselines (run on CI OS, not local Mac)
npx playwright test --update-snapshots

# Regenerate a specific test
npx playwright test dashboard.spec.ts --update-snapshots
```

Every `--update-snapshots` run should be a conscious decision, not a fix for flaky tests.

## Baseline Management

| Approach | Pros | Cons | Use when |
|----------|------|------|----------|
| **Committed to repo** | Simple, versioned, reviewable in PR | Repo size grows | < 20 baselines |
| **CI artifact storage** | No repo bloat | Harder to review | 50+ baselines |

**Default:** Commit baselines. Add `*-actual.png` and `*-diff.png` to `.gitignore`.

## CI Integration (GitHub Actions)

```yaml
# .github/workflows/visual-regression.yml
name: Visual Regression
on:
  pull_request:
    paths: ['app/**', 'components/**', 'styles/**', 'tailwind.config.*']

jobs:
  visual:
    runs-on: ubuntu-latest  # Baselines MUST match this OS
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test --project=visual-desktop --project=visual-mobile
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: visual-diff
          path: test-results/
          retention-days: 7
```

For Flutter golden tests in CI, see project-level `flutter/testing-strategy.md` (Golden Test Activation section).

## Universal Gotchas

### OS rendering variance (most common cause of flaky tests)

Fonts render differently on macOS, Linux, and Windows. Anti-aliasing, hinting, and subpixel rendering all vary.

**Fix:** Always generate baselines on the same OS that runs CI (typically `ubuntu-latest`). Never commit baselines generated on your local Mac.

### Font rendering differences

System fonts (San Francisco, Segoe UI) are not available on Linux CI. Web fonts may load inconsistently.

**Fix:** Use web fonts loaded via `@font-face`. Add `waitForLoadState('networkidle')` to ensure fonts are loaded before screenshot.

### Dynamic content (timestamps, avatars, user-generated data)

Content that changes between runs causes false positives.

**Fix:** Mask dynamic regions with Playwright's `mask` option. For timestamps, freeze time in tests. For avatars, use deterministic test data.

### Animations

CSS transitions, skeleton loaders, and JS animations cause pixel differences.

**Fix:** `animations: 'disabled'` in Playwright config. For JS animations, `waitForLoadState('networkidle')` or `waitForTimeout(500)` as last resort.

### Anti-aliasing across GPU/CPU rendering

CI runners use CPU rendering (no GPU). Anti-aliasing differs from local GPU rendering.

**Fix:** Use `maxDiffPixelRatio: 0.01` (1% tolerance). If still flaky, increase to 0.02. Never set to 0 (exact match is unrealistic in browsers).

### Dark mode inconsistencies

Theme-dependent components may render differently based on system preference vs forced theme.

**Fix:** Use `colorScheme: 'dark'` in Playwright project config to force dark mode consistently. Test both themes as separate baselines.

### Scrollable pages

Full-page screenshots capture different content depending on scroll position and lazy-loaded elements.

**Fix:** Use `fullPage: true` in `toHaveScreenshot()` options. Ensure all lazy-loaded content is triggered before capture. Or screenshot individual sections instead of full pages.

## Rules

- **Generate baselines on CI OS** (ubuntu-latest), never on local Mac. OS rendering variance is the #1 source of flaky visual tests
- **Mask dynamic content** (timestamps, avatars, user-generated content) in every visual test. Static layout is what you are protecting
- **Disable animations** (`animations: 'disabled'`, `caret: 'hide'`). Moving pixels are not meaningful differences
- **1% pixel tolerance** (`maxDiffPixelRatio: 0.01`) as starting point. Exact match (0) is unrealistic for browser rendering
- **Commit baselines** to the repo for small projects (< 20 screenshots). Use CI artifacts for large projects
- **Test both themes** (light + dark) as separate baselines when the project has dark mode
- **Visual tests are NOT unit tests.** They verify appearance, not behavior. Keep them in a separate folder (`tests/e2e/visual/`)
- **Update baselines intentionally.** Every `--update-snapshots` should be a conscious decision, not a workaround for flaky tests
- **`/visual-qa` covers quick checks.** Automated visual regression is for CI gates on mature projects, not for every PR on every project
- Cross-references: `global/principles-testing` (test pyramid), `global/browser-debugging` (agent-browser responsive QA, profile-level), `global/ci-test-gates` (visual regression as pre-production gate, profile-level)
- For Flutter golden tests: see project-level `flutter/testing-strategy.md` (Golden Test Activation section). Do not duplicate that content here
