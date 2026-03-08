# E2E Testing: Playwright

Page Object Model + `data-testid` + fast auth. Test 3-5 critical user flows in a real browser.

## Page Object Model (always)

```ts
// tests/e2e/fixtures/auth.fixture.ts
export class AuthPage {
  constructor(private page: Page) {}

  async goto() { await this.page.goto('/login'); }

  async login(email: string, password: string) {
    await this.page.fill('[data-testid="email"]', email);
    await this.page.fill('[data-testid="password"]', password);
    await this.page.click('[data-testid="login-btn"]');
    await this.page.waitForURL('/dashboard');
  }

  async expectLoggedIn() {
    await expect(this.page.locator('[data-testid="user-menu"]')).toBeVisible();
  }
}

// tests/e2e/auth.spec.ts
test('should login and see dashboard', async ({ page }) => {
  const auth = new AuthPage(page);
  await auth.goto();
  await auth.login('test@example.com', 'password123');
  await auth.expectLoggedIn();
});
```

## Selector strategy

```tsx
// In React components — add data-testid for E2E
<Button data-testid="submit-order">Place Order</Button>

// BAD: CSS selectors (break on refactor)
page.locator('.btn-primary.submit')

// GOOD: data-testid (stable)
page.locator('[data-testid="submit-order"]')

// ALSO GOOD: accessible selectors
page.getByRole('button', { name: 'Submit' })
page.getByLabel('Email')
```

Selector priority: `data-testid` > `aria-label` > role + name > text content. Never CSS classes or tag names.

## Fast auth (skip login UI)

```ts
// DON'T login through UI for every test — too slow
// DO create session via API, inject cookies
test.beforeEach(async ({ page }) => {
  const session = await createTestSession('test@example.com');
  await page.context().addCookies([{
    name: 'sb-access-token',
    value: session.access_token,
    domain: 'localhost',
    path: '/',
  }]);
});

// Only test login UI in auth-specific E2E tests
```

## Critical flows (3-5 max)

| Flow | Steps | Priority |
|------|-------|----------|
| Auth | Signup → Login → Logout | P0 |
| Purchase | Browse → Cart → Checkout → Pay | P0 |
| Profile | Edit → Upload → Save | P1 |
| Search | Search → Filter → View | P1 |

## Playwright config

```ts
export default defineConfig({
  testDir: './tests/e2e',
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  use: {
    baseURL: 'http://localhost:3000',
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 720 } } },
    { name: 'mobile', use: { viewport: { width: 375, height: 667 } } },
  ],
});
```

## Rules

- **Page Objects for every page** — never put selectors directly in tests
- **`data-testid`** as primary selector — most stable
- **Fast auth** — login via API for non-auth tests, only test login UI once
- **3-5 critical flows only** — E2E is slow, focus on what matters
- **Screenshots on failure** — auto-captured for debugging
- **Mobile + Desktop** — test both viewports
- **Retry in CI only** — flaky locally means the test needs fixing
- **`.spec.ts`** for Playwright, `.test.ts` for Vitest — never mix
- See also: `testing-strategy` for overall test pyramid
- See also: `ai-assisted-testing` for using AI to generate E2E scaffolds
