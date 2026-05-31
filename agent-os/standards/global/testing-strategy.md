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

Two layers, picked by what you assert:

| Layer | Tool | When to use |
|-------|------|-------------|
| Client-SDK integration | Vitest + `@supabase/supabase-js` (anon key) | End-to-end behavior of a hook or RPC under RLS, including PostgREST silent failures (200 + 0 rows) |
| Database integration | pgTAP + `supabase-test-helpers` | Per-policy correctness, role-switching, INSERT/UPDATE parity, SQL-level proofs that survive client refactors |

### Client SDK layer (Vitest)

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

### pgTAP layer (database integration)

pgTAP is the official Supabase-recommended tool for RLS integration testing
(see https://supabase.com/docs/guides/local-development/testing/pgtap-extended).
The `supabase-test-helpers` extension (https://github.com/usebasejump/supabase-test-helpers)
adds role-switching helpers that let one test impersonate any user.

Setup once per project (loaded by Supabase CLI when you run `supabase test db`):

```sql
-- supabase/tests/000-setup-tests-hooks.sql (runs first, alphabetical order)
create extension if not exists pgtap with schema extensions;
select dbdev.install('supabase-dbdev');
select dbdev.install('basejump-supabase_test_helpers');
create extension if not exists "basejump-supabase_test_helpers" version '0.0.6';
```

Helpers used in every test:

| Helper | Purpose |
|--------|---------|
| `tests.create_supabase_user(email)` | Inserts a real `auth.users` row, returns `uuid`. Use in `before` hook. |
| `tests.authenticate_as(email)` | Switches JWT context. Subsequent queries run as that user. |
| `tests.get_supabase_uid(email)` | Returns the user's `uuid` for use in foreign keys. |
| `tests.clear_authentication()` | Resets to anon role. |

INSERT and UPDATE need different assertions because PostgREST behaves differently:

- **INSERT blocked** by RLS throws SQL error `42501` (permission denied). Test with `throws_ok()`.
- **UPDATE/DELETE blocked** by RLS does NOT throw. The WHERE clause filters the row out, so 0 rows are affected and HTTP 200 is returned. Test with `lives_ok()` plus a count check on the row's actual state.

### Pattern: INSERT/UPDATE parity (privilege escalation guard)

A frequent exploit class: INSERT policy validates a business condition (e.g. `has_license()`),
UPDATE policy does not. The user creates a row legitimately, loses access to the condition,
and keeps mutating the row. The pgTAP test proves both sides are guarded.

```sql
-- supabase/tests/posts-rls.test.sql
begin;
select plan(4);

select tests.create_supabase_user('owner@test.com');
select tests.create_supabase_user('viewer@test.com');

-- Setup: owner creates a post while licensed
select tests.authenticate_as('owner@test.com');
insert into posts (id, author_id, title, status)
  values (gen_random_uuid(), tests.get_supabase_uid('owner@test.com'), 'first post', 'draft');

-- 1. INSERT blocked for non-author (throws 42501)
select tests.authenticate_as('viewer@test.com');
select throws_ok(
  $$ insert into posts (author_id, title, status)
     values (tests.get_supabase_uid('owner@test.com'), 'spoof', 'draft') $$,
  '42501',
  'viewer cannot insert post as owner'
);

-- 2. UPDATE silent-failure pattern (lives_ok + count check)
select lives_ok(
  $$ update posts set title = 'hacked' where author_id = tests.get_supabase_uid('owner@test.com') $$,
  'viewer update returns 0 rows (no error)'
);

select is(
  (select title from posts where author_id = tests.get_supabase_uid('owner@test.com')),
  'first post',
  'UPDATE was silently filtered, original title preserved'
);

-- 3. DELETE silent-failure parity (same shape)
select lives_ok(
  $$ delete from posts where author_id = tests.get_supabase_uid('owner@test.com') $$,
  'viewer delete returns 0 rows (no error)'
);

select * from finish();
rollback;
```

Run with: `supabase test db` (uses local Postgres, no production risk).

### Conventions

- Tests live in `supabase/tests/`. Hook file `000-setup-tests-hooks.sql` runs first (alphabetical).
- One `.test.sql` per table or RPC. Wrap each test in `begin; ... rollback;` so they cannot pollute the local DB.
- For every INSERT policy with a business condition, write a paired UPDATE test. Missing parity is privilege escalation.
- Use `throws_ok()` for INSERT/DELETE that should be rejected at SQL level.
- Use `lives_ok()` plus `is(...)` count or value check for UPDATE/DELETE that PostgREST silently filters.
- Keep client-SDK tests for end-to-end behavior; keep pgTAP tests for per-policy proofs. They complement, they do not replace each other.
- See also: `supabase/rls-pragmatic` (policy design), `supabase/rls-silent-failures` (UPDATE/DELETE 200 + 0 rows in client code).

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

## SSR Smoke Test

Validates that Next.js pages render correctly server-side and that metadata actually
reaches the HTML output. This catches SSR drift: cases where `export const metadata`
exists in the source but the rendered HTML is missing the tags (rare but possible with
misconfigured layouts or Suspense boundaries wrapping metadata).

Source: synthesis.md CP-04 (build-new reverse engineering, 2026-05-23).

### When to run

Run the SSR smoke test:
- As part of CI after the build step (before deploy)
- As part of the post-deploy verification checklist
- Any time page metadata is added or modified

### What to test

Fetch 3 public routes via HTTP and assert on the raw HTML:

```ts
// apps/web/tests/integration/ssr-metadata.test.ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

const PUBLIC_ROUTES = [
  { path: "/", titleMatch: /Pareto|App Name/ },
  { path: "/login", titleMatch: /Sign in|Log in/ },
  { path: "/sign-up", titleMatch: /Sign up|Create account/ },
];

describe("SSR Smoke Test", () => {
  for (const route of PUBLIC_ROUTES) {
    it(`${route.path} renders title and og:title in HTML`, async () => {
      const res = await fetch(`${BASE_URL}${route.path}`);
      expect(res.status).toBe(200);

      const html = await res.text();

      // title tag present
      expect(html).toMatch(/<title>/);
      expect(html).toMatch(route.titleMatch);

      // og:title meta tag present
      expect(html).toMatch(/property="og:title"/);

      // description meta tag present
      expect(html).toMatch(/name="description"/);
    });
  }
});
```

### CI integration

Run the SSR smoke test after `next build` in the CI pipeline:

```yaml
- name: SSR smoke test
  run: |
    pnpm build
    pnpm start &
    sleep 5
    pnpm vitest run tests/integration/ssr-metadata.test.ts
  env:
    TEST_BASE_URL: http://localhost:3000
```

### Rules for SSR smoke tests

- Test at minimum 3 public routes: home, login, one marketing page.
- Assert `<title>`, `property="og:title"`, and `name="description"` are present in the raw HTML string.
- Run on every CI build. A build that passes TypeScript but fails SSR metadata is a broken build.
- See also: `frontend/mandatory-page-metadata` for the metadata export requirement.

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
- **pgTAP for per-policy correctness.** Vitest + anon client for end-to-end behavior. INSERT block = `throws_ok()`, UPDATE/DELETE block = `lives_ok()` plus value/count check (PostgREST returns 200 + 0 rows)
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
pnpm --filter @pareto/mobile test        # All tests
pnpm --filter @pareto/mobile test:ci     # CI mode with coverage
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
appId: ${MAESTRO_APP_ID:-com.pareto.mobile}
---
- launchApp
- assertVisible: "Welcome back"
- tapOn: "you@example.com"
- inputText: ${MAESTRO_TEST_EMAIL:-admin@example.com}
- tapOn: "Your password"
- inputText: ${MAESTRO_TEST_PASSWORD:-Password123!}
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
- **Turbo caching:** `@pareto/mobile#test` has explicit inputs/outputs for cache correctness
