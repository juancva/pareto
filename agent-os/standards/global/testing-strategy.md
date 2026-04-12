# Testing Strategy

TDD for critical business logic. 80/20 for standard CRUD/UI. Vitest for unit/integration, Playwright for E2E.

> **Spec-first:** Tests verify spec contracts. Without a spec, tests can verify the wrong behavior.
> See `spec-driven-development` for the contract layer that feeds TDD.

## TDD required for

- Financial calculations (prices, fees, refunds)
- Permission/authorization logic
- State transitions (order statuses, workflows)
- Webhook handlers (Stripe, external services)
- Multi-tenant boundaries
- RLS policies

## 80/20 for everything else

- Implement first, then add tests covering happy path + most likely error path
- Regression tests when fixing bugs
- Skip tests for: pure UI layout, static pages, simple getters

## Test pyramid

```
        /  E2E  \          3-5 critical flows (Playwright)
       /----------\
      / Integration \       Hook + RPC + DB together (Vitest)
     /----------------\
    /    Unit Tests     \   Pure functions, schemas, utils (Vitest)
```

## Toolchain setup

```bash
# Vitest (unit + integration)
pnpm add -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/dom vite-tsconfig-paths @testing-library/jest-dom

# MSW (API mocking)
pnpm add -D msw

# Playwright (E2E)
pnpm create playwright
```

### vitest.config.mts

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
  },
});
```

### vitest.setup.ts (with MSW)

```ts
import "@testing-library/jest-dom";
import { beforeAll, afterEach, afterAll } from "vitest";
import { server } from "./src/mocks/node";

beforeAll(() => server.listen({ onUnhandledRequest: "warn" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

## File organization

```
src/features/auth/
├── components/LoginForm.tsx
├── components/LoginForm.test.tsx    # unit test NEXT TO the file
├── hooks/useLogin.ts
├── hooks/useLogin.test.ts
└── __tests__/auth-flow.test.ts      # integration: multi-file flows

tests/
├── e2e/auth.spec.ts                 # Playwright E2E
├── e2e/fixtures/auth.fixture.ts     # Page Objects
├── setup/vitest.setup.ts
└── factories/user.factory.ts        # test data factories
```

| Test type   | File name                | Location                     |
| ----------- | ------------------------ | ---------------------------- |
| Unit test   | `[filename].test.ts`     | Next to source file          |
| Integration | `[feature]-flow.test.ts` | `features/[name]/__tests__/` |
| E2E         | `[flow].spec.ts`         | `tests/e2e/`                 |
| Factory     | `[entity].factory.ts`    | `tests/factories/`           |

## React Server Components

| Component type                    | How to test                            |
| --------------------------------- | -------------------------------------- |
| Sync Server Component             | Vitest + React Testing Library         |
| Async Server Component (`await`)  | Playwright E2E only                    |
| Client Component (`"use client"`) | Vitest + React Testing Library         |
| Server Action                     | Test the function directly (unit test) |

## Mocking strategy

| Mock (external boundaries)  | Don't mock (internal logic)           |
| --------------------------- | ------------------------------------- |
| HTTP APIs (Stripe, Resend)  | Business logic functions              |
| File system / storage       | Utility functions                     |
| Date/Time (`new Date()`)    | Database queries in integration tests |
| Browser APIs (localStorage) | React hooks (test via component)      |
| Environment variables       | Supabase RPC (use test project)       |

```ts
// Unit tests: mock Supabase client
vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: vi.fn(),
    from: vi.fn(() => ({
      select: vi.fn().mockResolvedValue({ data: mockProducts, error: null }),
    })),
  },
}));

// Integration tests: use REAL Supabase test project
const supabase = createClient(TEST_SUPABASE_URL, TEST_SUPABASE_ANON_KEY);
```

### Stripe webhook mocking

```ts
function createMockWebhookEvent(type: string, data: object) {
  const payload = JSON.stringify({
    id: "evt_test_123",
    type,
    data: { object: data },
  });
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: TEST_WEBHOOK_SECRET,
  });
  return { payload, signature };
}
```

### Time mocking

```ts
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-15T10:00:00Z"));
});
afterEach(() => vi.useRealTimers());
```

### React Query test wrapper

```tsx
function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function renderWithQuery(ui: React.ReactElement) {
  const client = createTestQueryClient();
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
```

## RLS testing

```ts
// NEVER use service_role for RLS assertions
const adminClient = createClient(url, SERVICE_ROLE_KEY); // setup/teardown ONLY
const userClient = createClient(url, ANON_KEY); // actual assertions

// BAD
const { data } = await adminClient.from("resources").select(); // bypasses RLS!

// GOOD
const { data } = await userClient.from("resources").select();
expect(data).toHaveLength(1); // only their own
```

## Regression testing

Every bug fix MUST include a test that would have caught the bug.

```ts
it("should not double-charge when cart has duplicates (fix: #123)", () => {
  const cart = [
    createTestProduct({ id: "prod-1", price: 100 }),
    createTestProduct({ id: "prod-1", price: 100 }),
  ];
  expect(calculateTotal(cart)).toBe(200);
});
```

| Category                                    | Priority            |
| ------------------------------------------- | ------------------- |
| Financial (double charges, wrong totals)    | P0 — always         |
| Auth (session leaks, permission bypasses)   | P0 — always         |
| Data integrity (duplicates, wrong cascades) | P0 — always         |
| UI crashes (removeChild, infinite loops)    | P1 — usually        |
| UX bugs (wrong redirects, stale data)       | P2 — when impactful |

## Post-Deploy Verification

After deploying to staging, verify observability works before merging to main. Steps 1, 3, 4 apply only if PostHog is configured (see ADR-0022).

1. **Check PostHog** (if configured) — open dashboard, filter last 5 minutes: confirm no new errors
2. **Session replay** — if E2E fails and the cause isn't obvious, check session replay for the test user
3. **Verify tracking** — trigger a key user action, confirm the event appears in PostHog Events
4. **Error boundary** — trigger intentionally, verify it appears in PostHog Error Tracking
5. **DB layer** — check `system_logs` table for any PL/pgSQL errors (PostHog can't capture these)

```ts
// Quick error verification in dev
import { reportError } from "@/lib/observability";
reportError(new Error("test-error"), { source: "manual-test" });
// PostHog → Error Tracking → should appear within seconds
```

## Rules

- **TDD** for financial, auth, state transitions, webhooks
- **80/20** for CRUD/UI — happy path + most likely error
- **Colocate unit tests** — `File.test.ts` next to `File.ts`
- **`.test.ts`** for Vitest, **`.spec.ts`** for Playwright — never mix
- **Mock at boundaries** — external APIs, time, browser APIs. Never mock internals
- **If you need 10+ mocks** for one test → code is too coupled, refactor first
- **Reset mocks** in `afterEach` — stale mocks cause flaky tests
- **React Query:** always provide test `QueryClient` with `retry: false`
- **Admin client: setup/teardown ONLY.** User client: all RLS assertions
- **Bug fix = regression test** — write test BEFORE fixing
- **One flow per file** — `auth-flow.test.ts`, `purchase-flow.test.ts`
- See also: `e2e-playwright-patterns` for Playwright Page Object Model
- See also: `ai-assisted-testing` for AI-generated test workflows
- See also: `ci-test-gates` for which tests block merge
- See also: `test-data-management` for test data factories
- **Post-deploy: check PostHog** — no new errors before merging staging → main
- See also: `observability-developer-workflow` for the full post-deploy verification checklist

## Mobile Testing

### Priority tiers

| Tier | Domain | Gate | Examples |
|------|--------|------|----------|
| P0 (deploy gate) | Auth flows, push registration | CI blocks deploy | login, sign-up, forgot-password, OAuth PKCE, push token register |
| P1 (PR gate) | Account management, business logic | PR blocks merge | profile edit, notification bell, form validation |
| P2 (periodic) | UI states, edge cases | Nightly/manual | loading skeletons, error boundaries, empty states |

### Component tests (RNTL)

Use `@testing-library/react-native` with `jest-expo/ios` preset. Same philosophy as web: test behavior, not implementation.

```bash
# Install
pnpm add -D jest-expo @testing-library/react-native react-test-renderer @types/jest

# Run
pnpm --filter @blueprint/mobile test        # All tests
pnpm --filter @blueprint/mobile test:ci     # CI mode with coverage
```

**Test location:** `apps/mobile/__tests__/{feature}/` (folder-per-feature tree). Drop-in scalable: add new features as new folders.

**Centralized mocks:** `apps/mobile/__mocks__/` (one file per native module). Jest auto-resolves. Tests never duplicate mock boilerplate.

**Accessing mock internals:** Use `(createClient as jest.Mock)()` pattern to get mock return values at runtime. Avoid exporting named mock objects (`__mockAuth`) that conflict with real type definitions.

**Key gotchas:**
- `jest-expo/ios` (single platform) avoids web project failures from `jest-expo/universal`
- RNTL extend-expect loads via `setupFilesAfterFramework` (needs `expect` global)
- `transformIgnorePatterns` must allowlist all RN ecosystem packages (@rn-primitives, nativewind, cva, clsx)
- `react-test-renderer` version must exactly match React version
- Components with `isEditingRef` guards need explicit `fireEvent(input, "focus")` before `changeText`

### E2E tests (Maestro)

Maestro uses declarative YAML flows for mobile E2E testing. Runs nightly in CI (not per-PR, for performance).

```yaml
# e2e/login.yaml
appId: ${MAESTRO_APP_ID:-com.blueprint.mobile}
---
- launchApp
- assertVisible: "Welcome back"
- tapOn: "you@example.com"
- inputText: ${MAESTRO_TEST_EMAIL:-admin@test.com}
- tapOn: "Your password"
- inputText: ${MAESTRO_TEST_PASSWORD:-testpass123}
- tapOn: "Sign in"
- assertVisible:
    text: "Dashboard"
    timeout: 10000
```

Install: `curl -Ls "https://get.maestro.mobile.dev" | bash`. Run: `maestro test apps/mobile/e2e/login.yaml`.

**Env var injection:** Credentials via `${VAR:-default}`. CI injects secrets; local dev uses defaults matching `supabase/seed.sql` users.

### Shared package tests

Packages in `packages/` (hooks, validators, utils) are tested with Vitest, same as web. They contain no platform-specific code.

### Scripts

```json
{
  "test": "jest",
  "test:watch": "jest --watch",
  "test:ci": "jest --ci --coverage"
}
```

### CI strategy

- **Unit/component tests:** Run in `mobile-e2e.yml` as first step (fast fail before Maestro)
- **Maestro E2E:** Nightly + manual dispatch (expensive: macOS runner + iOS simulator build)
- **Turbo caching:** `@blueprint/mobile#test` has explicit inputs/outputs for cache correctness
