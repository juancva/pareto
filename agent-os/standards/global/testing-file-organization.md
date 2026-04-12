# Testing: File Organization

Every developer should know WHERE tests live and HOW to name them without asking.

## File Structure

```
app/                                    # Next.js App Router (or src/ for Vite)
├── (protected)/
│   ├── dashboard/
│   │   ├── page.tsx
│   │   └── page.test.tsx              # Unit test NEXT TO the file
│   └── settings/
│       ├── page.tsx
│       └── page.test.tsx
├── auth/
│   ├── login/
│   │   └── page.tsx
│   └── __tests__/
│       └── auth-flow.test.ts          # Integration: multi-file flows
lib/
├── supabase/
│   ├── client.ts
│   └── client.test.ts
├── utils.ts
└── utils.test.ts
components/
├── ui/                                 # shadcn — don't test
├── auth-button.tsx
└── auth-button.test.tsx
hooks/
├── use-profile.ts
└── use-profile.test.ts
tests/
├── e2e/                               # Playwright E2E tests
│   ├── auth.spec.ts
│   ├── checkout.spec.ts
│   └── fixtures/
│       ├── auth.fixture.ts
│       └── checkout.fixture.ts
├── setup/
│   ├── vitest.setup.ts
│   └── test-utils.tsx
└── factories/
    ├── user.factory.ts
    └── product.factory.ts
```

## Naming Conventions

| Test type | File name | Location |
|-----------|-----------|----------|
| Unit test | `[filename].test.ts` | Next to the source file |
| Feature integration | `[feature]-flow.test.ts` | `features/[name]/__tests__/` |
| E2E test | `[flow].spec.ts` | `tests/e2e/` |
| Test factory | `[entity].factory.ts` | `tests/factories/` |
| Page object | `[page].fixture.ts` | `tests/e2e/fixtures/` |

## BAD

```
# Tests dumped in a separate mirror directory
tests/
├── components/
│   └── auth-button.test.tsx    # Far from the source — hard to find
├── hooks/
│   └── use-profile.test.ts
```

## GOOD

```
# Unit tests colocated, integration tests in __tests__/
hooks/
├── use-profile.ts
└── use-profile.test.ts        # Right next to the source
app/auth/
├── login/page.tsx
└── __tests__/
    └── auth-flow.test.ts      # Multi-file integration test
```

## Rules

- Colocate unit tests -- `File.test.ts` next to `File.ts`
- `__tests__/` folder only for feature-level integration tests (multi-file flows)
- `tests/e2e/` at project root for Playwright (separate from unit tests)
- `.test.ts` for Vitest, `.spec.ts` for Playwright -- never mix
- Describe blocks match the component/hook name exactly
- Test names start with "should" + action + condition
- Test factories in `tests/factories/` -- one per entity, reusable across tests
- Test setup (providers, utilities) in `tests/setup/`
- Cross-references: `global/testing-strategy`, `global/mocking-strategy`, `global/test-data-management`
