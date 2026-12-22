# Testing tooling

Mechanism reference for the Pareto test stack. Philosophy (Pareto 80/20, TDD-for-critical, mock-at-boundaries, what-NOT-to-test, interface-is-test-surface) lives in the companion user skill `standards` (`testing-philosophy.md`). Cross-ref sibling: [`supabase-rpc-rls.md`](supabase-rpc-rls.md) (RLS/RPC test surface).

---

## Test stack: when to use each tool

| Tool                                 | Layer                   | When                                                                     |
| ------------------------------------ | ----------------------- | ------------------------------------------------------------------------ |
| **Vitest** + RTL + jsdom             | Unit + integration      | Pure functions, hooks, validators, RSC (sync), Server Actions            |
| **MSW**                              | Network mocking         | Mock external HTTP boundaries in Vitest (Stripe, Resend, 3rd-party APIs) |
| **pgTAP** + supabase-test-helpers    | DB / RLS                | Per-policy proofs, role-switching, INSERT/UPDATE parity                  |
| **Playwright**                       | E2E + visual regression | 3-5 critical web flows; cross-browser only when Safari/Firefox required  |
| **claude-in-chrome / agent-browser** | Manual QA               | Quick visual QA, form testing, before/after evidence screenshots         |

Async Server Components (`await` in RSC) are Playwright-only; the jsdom environment cannot await them.

---

## Test scripts (AGENTS.md canonical names)

```bash
pnpm test:critical   # P0 only (auth, money, perms), deploy gate
pnpm test:pr         # All unit + integration, PR gate
pnpm test:ci         # P0 + key P1 (auth, RPCs, logging), CI pipeline
pnpm test:all        # Full suite incl. integration + E2E
```

The AGENTS.md names above are authoritative; do not invent `test:unit` / `test:integration` / `test:e2e` variants.

---

## CI gate mapping

| Gate           | Trigger                        | Must pass                                                                                                                             | Blocks                                   |
| -------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Agent edit     | Claude Code edits a TS/JS file | ESLint on that file (`.claude/hooks/lint-edited-file.sh`)                                                                             | Nothing; returns the errors to the agent |
| Pre-commit     | `git commit`                   | ESLint + Prettier on staged files, whole repo                                                                                         | Local commit                             |
| Pre-merge      | PR to `dev`                    | lint + import cycles (`pnpm depcruise:check`) + unused code (`pnpm knip`) + TS + unit + integration + full review + slop-removal pass | Merge to dev                             |
| Staging        | After merge to `dev`           | E2E + visual regression                                                                                                               | Production deploy                        |
| Pre-production | PR to `main`                   | Full suite + visual regression                                                                                                        | Production release                       |

Rules:

- `retries: 2` in Playwright only. Never in Vitest, a flaky unit test is a broken test.
- Flaky after 2 fix attempts: `test.skip` + ticket. Delete if skipped >2 weeks.
- Coverage floor: 70% lines/functions baseline; 90% for business logic + utilities. Coverage % is a floor, not a goal.

---

## Lint and size limits

One config for the whole repo: `eslint.config.mjs` at the root covers `apps/`, `packages/`, `supabase/functions/` and `scripts/`. Limits, as errors: file 800 code lines, function 80, cyclomatic complexity 15, nesting 4, parameters 4. Test files skip the function limit; `components/ui/` (third-party) skips all of them. Reasoning and how to split: `standards` → `code-quality.md` § Size and complexity limits.

`eslint-suppressions.json` holds the violations that existed when the limits arrived. It only shrinks: after splitting a function run `pnpm lint --prune-suppressions` and commit the file. Never run `--suppress-all` or `--suppress-rule` to get a change through. It counts violations per file and rule, so a listed function can still grow: when you touch one, split it.

**No comments.** The local rule `local/why-comments-only` (in `eslint.config.mjs`) rejects every comment except two kinds: directives a tool reads (`eslint-*`, `@ts-*`, `@vitest-*`, `realtime: skipped`, `@type` in JS files) and `WHY: ` plus one short sentence. Use `WHY: ` only for a constraint the code cannot show and whose loss would cause a harmful edit: a security reason, a vendor bug, a required order. The same policy applies to SQL, shell, CSS, YAML and TOML, where no linter checks it.

---

## Toolchain setup

```bash
# Vitest + RTL
pnpm add -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/dom \
  vite-tsconfig-paths @testing-library/jest-dom

# MSW
pnpm add -D msw

# Playwright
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
    coverage: {
      thresholds: { lines: 70, functions: 70, branches: 60 },
    },
  },
});
```

### vitest.setup.ts

```ts
import "@testing-library/jest-dom";
import { beforeAll, afterEach, afterAll } from "vitest";
import { server } from "./src/mocks/node";

beforeAll(() => server.listen({ onUnhandledRequest: "warn" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

### React Query test wrapper

```ts
function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}
```

---

## RLS two-layer tests

Every RLS policy needs BOTH layers. They complement; neither replaces the other.

| Layer                  | Tool                          | What it catches                                                           |
| ---------------------- | ----------------------------- | ------------------------------------------------------------------------- |
| Client-SDK integration | Vitest + anon key             | End-to-end behavior incl. PostgREST silent failures (200 + 0 rows)        |
| Database integration   | pgTAP + supabase-test-helpers | Per-policy correctness, role-switching, INSERT/UPDATE parity at SQL level |

### Client-SDK layer

```ts
// NEVER service_role for RLS assertions
const adminClient = createClient(url, SERVICE_ROLE_KEY); // setup/teardown ONLY
const userClient = createClient(url, ANON_KEY); // all assertions

// BAD: bypasses RLS
const { data } = await adminClient.from("resources").select();

// GOOD: asserts through RLS
const { data } = await userClient.from("resources").select();
expect(data).toHaveLength(1); // only their own row
```

### pgTAP layer

Setup once per project:

```sql
-- supabase/tests/000-setup-tests-hooks.sql
create extension if not exists pgtap with schema extensions;
select dbdev.install('supabase-dbdev');
select dbdev.install('basejump-supabase_test_helpers');
create extension if not exists "basejump-supabase_test_helpers" version '0.0.6';
```

Key helpers: `tests.create_supabase_user(email)`, `tests.authenticate_as(email)`, `tests.get_supabase_uid(email)`, `tests.clear_authentication()`.

INSERT/UPDATE assertion difference (PostgREST behavior):

- INSERT blocked by RLS throws SQL error `42501`. Test with `throws_ok()`.
- UPDATE/DELETE blocked by RLS does NOT throw: the WHERE clause silently filters, HTTP 200 + 0 rows. Test with `lives_ok()` + value check.

### INSERT/UPDATE parity pattern (privilege-escalation guard)

Every INSERT policy with a business condition MUST have a paired UPDATE test. Missing parity is privilege escalation.

```sql
-- supabase/tests/posts-rls.test.sql
begin;
select plan(4);

select tests.create_supabase_user('owner@example.com');
select tests.create_supabase_user('viewer@example.com');

select tests.authenticate_as('owner@example.com');
insert into posts (id, author_id, title, status)
  values (gen_random_uuid(), tests.get_supabase_uid('owner@example.com'), 'first post', 'draft');

-- INSERT blocked for non-author (throws 42501)
select tests.authenticate_as('viewer@example.com');
select throws_ok(
  $$ insert into posts (author_id, title, status)
     values (tests.get_supabase_uid('owner@example.com'), 'spoof', 'draft') $$,
  '42501', 'viewer cannot insert as owner'
);

-- UPDATE silent-failure: lives_ok + value check
select lives_ok(
  $$ update posts set title = 'hacked'
     where author_id = tests.get_supabase_uid('owner@example.com') $$,
  'viewer update returns 0 rows'
);
select is(
  (select title from posts where author_id = tests.get_supabase_uid('owner@example.com')),
  'first post', 'UPDATE silently filtered, original preserved'
);

select * from finish();
rollback;
```

Run: `supabase test db` (local Postgres only, no production risk).

---

## Test file organization

Tests colocate with source; the only exception is multi-file integration flows.

```
apps/web/
├── app/(app)/dashboard/
│   ├── page.tsx
│   └── page.test.tsx              # unit, next to source
├── app/(auth)/
│   └── __tests__/
│       └── auth-flow.test.ts      # integration, multi-file flow
├── lib/utils.ts
└── lib/utils.test.ts

tests/
├── e2e/
│   ├── auth.spec.ts               # Playwright, .spec.ts
│   └── fixtures/auth.fixture.ts
├── integration/
│   └── ssr-metadata.test.ts       # SSR smoke test
├── factories/
│   └── user.factory.ts
└── setup/
    └── vitest.setup.ts

supabase/tests/
├── 000-setup-tests-hooks.sql
└── posts-rls.test.sql
```

| Test type   | Extension     | Location             |
| ----------- | ------------- | -------------------- |
| Unit        | `.test.ts`    | Next to source file  |
| Integration | `.test.ts`    | `feature/__tests__/` |
| E2E         | `.spec.ts`    | `tests/e2e/`         |
| Visual      | `.spec.ts`    | `tests/e2e/visual/`  |
| Factory     | `.factory.ts` | `tests/factories/`   |
| pgTAP       | `.test.sql`   | `supabase/tests/`    |

✅ `.test.ts` for Vitest, `.spec.ts` for Playwright, never mix.
❌ Never dump tests in a mirror `tests/components/` tree separate from source.

---

## Test data factories

```ts
// tests/factories/user.factory.ts
import { faker } from "@faker-js/faker";

export function createTestUser(overrides?: Partial<User>): User {
  return {
    id: faker.string.uuid(),
    email: faker.internet.exampleEmail(), // @example.com, never @test.com
    name: faker.person.fullName(),
    role: "user",
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

// Usage
const admin = createTestUser({ role: "admin" });
```

Rules:

- `beforeEach` for fresh data, never share mutable state between tests.
- DB seeding via `supabase.auth.admin.createUser()` (service_role); cleanup after E2E suite.
- Never test against production data; always use local or dedicated test project.
- `faker.seed(123)` for reproducible deterministic tests when needed.

---

## Test user conventions

✅ **Always `@example.com`.** RFC 2606 + RFC 6761: permanently IANA-reserved, never bounces.
❌ **Never `@test.com`.** Real ICANN-registered domain. No MX records but triggers hard bounces logged by Resend/Postmark, damages sender reputation.

| Type                      | Pattern                         | Where                                          |
| ------------------------- | ------------------------------- | ---------------------------------------------- |
| A. Deterministic seed     | `persona@example.com`           | `supabase/seed.sql`                            |
| B. AI-generated realistic | `{base}+{tag}@{working_domain}` | `.claude/test-identity.local.yml` (gitignored) |
| C. QA human               | real address                    | local, never committed                         |
| D. Ephemeral E2E          | `e2e-${RUN_ID}@example.com`     | test code only, never seeded                   |

Seed personas (from `supabase/seed.sql`): `admin@example.com`, `owner@example.com`, `member@example.com`, all with password `Ab12345678.` and `email_confirmed_at = now()`.

Canonical env vars: `TEST_USER_EMAIL` / `TEST_USER_PASSWORD`. All aliases (`SMOKE_TEST_EMAIL`, `MAESTRO_TEST_EMAIL`) MUST map to the same values.

Local mail capture: Mailpit at `http://127.0.0.1:54324` intercepts all outbound local auth mail with no config needed.

---

## Visual regression (Playwright)

The when-to-invest decision tree lives in the user skill `testing-philosophy.md`. This section covers setup only.

```ts
// playwright.config.ts
export default defineConfig({
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01, // 1% tolerance, never 0 (unrealistic)
      animations: "disabled", // freeze CSS/JS animations
      caret: "hide",
    },
  },
  projects: [
    { name: "visual-desktop", use: { viewport: { width: 1280, height: 720 } } },
    { name: "visual-mobile", use: { viewport: { width: 375, height: 812 } } },
    { name: "visual-dark", use: { viewport: { width: 1280, height: 720 }, colorScheme: "dark" } },
  ],
});
```

```ts
// tests/e2e/visual/dashboard.spec.ts
test("dashboard layout matches baseline", async ({ page }) => {
  await page.goto("/portal/dashboard");
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveScreenshot("dashboard.png", {
    mask: [page.locator('[data-testid="timestamp"]'), page.locator('[data-testid="avatar"]')],
  });
});
```

CI workflow triggers on `app/**`, `components/**`, `styles/**`, `tailwind.config.*`. Runs `ubuntu-latest`, baselines committed from CI OS, never local Mac (OS font rendering differs). Upload `test-results/` as artifact on failure.

Common gotchas:

- OS rendering variance is #1 cause of flaky visual tests. Generate baselines on `ubuntu-latest`.
- Web fonts: `waitForLoadState('networkidle')` before screenshot.
- Mask timestamps, avatars, user-generated content, static layout is what you protect.
- `--update-snapshots` is a conscious decision, not a flakiness fix.

---

## Browser-based QA (claude-in-chrome / agent-browser)

Use for manual QA and evidence-based verification, NOT as a substitute for automated tests.

```bash
# GOOD: snapshot + refs workflow (agent-browser)
agent-browser open http://localhost:3000/login
agent-browser wait --load networkidle   # always before snapshot
agent-browser snapshot -i               # get interactive refs
agent-browser fill @e1 "admin@example.com"
agent-browser click @e3
agent-browser screenshot /tmp/after-login.png

# BAD: parse raw HTML
curl http://localhost:3000 | grep 'id="submit"'
```

Rules:

- Always `wait --load networkidle` after `open` before `snapshot` (avoids pre-hydration refs).
- Re-snapshot after navigation or DOM change (refs invalidate).
- Remove ALL `[DEBUG:...]` console.logs before commit.
- Before/after screenshots for evidence-based fix verification.
- `claude-in-chrome` (`claude --chrome`): human-assisted QA, real Chrome session.
- `agent-browser`: autonomous headless E2E, 93% fewer tokens, CI-ready.
- Chrome DevTools MCP: deep debugging (network, perf, source maps); delegate complex calls to a `debugger` agent.

---

## SSR smoke test

Catches metadata drift: pages where `export const metadata` exists in source but `<title>` / `og:title` are missing from rendered HTML.

```ts
// apps/web/tests/integration/ssr-metadata.test.ts
const PUBLIC_ROUTES = [
  { path: "/", titleMatch: /Pareto|App Name/ },
  { path: "/login", titleMatch: /Sign in|Log in/ },
  { path: "/sign-up", titleMatch: /Sign up|Create account/ },
];

describe("SSR Smoke Test", () => {
  for (const route of PUBLIC_ROUTES) {
    it(`${route.path} renders title and og:title`, async () => {
      const res = await fetch(
        `${process.env.TEST_BASE_URL ?? "http://localhost:3000"}${route.path}`,
      );
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).toMatch(/<title>/);
      expect(html).toMatch(route.titleMatch);
      expect(html).toMatch(/property="og:title"/);
      expect(html).toMatch(/name="description"/);
    });
  }
});
```

Run in CI after `next build`, before deploy. A build that passes TypeScript but fails SSR metadata is a broken build.

---

## Shared packages

Shared packages (`packages/hooks`, `packages/validators`, `packages/utils`) use Vitest, same as web.

---

## Cross-references

- `testing-philosophy.md` (user skill), Pareto 80/20, TDD-for-critical, what-NOT-to-test, visual regression when-to-invest
- `./supabase-rpc-rls.md`, RLS policy design + two-layer RLS test patterns
