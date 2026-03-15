# Testing: Mocking Strategy

Mock external boundaries, not internal logic. Over-mocking creates tests that pass but don't prove anything.

## What to Mock vs What NOT to Mock

| Mock (external boundaries) | Don't mock (internal logic) |
|---------------------------|---------------------------|
| HTTP APIs (Stripe, Resend, etc.) | Business logic functions |
| File system / storage | Utility functions |
| Date/Time (`new Date()`) | Database queries in integration tests |
| Browser APIs (localStorage, navigator) | React hooks (test via component) |
| Environment variables | Supabase RPC calls (use test project) |

## Supabase Mocking

```ts
// Unit tests: mock the Supabase client
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(),
    from: vi.fn(() => ({
      select: vi.fn().mockResolvedValue({ data: mockProducts, error: null }),
      insert: vi.fn().mockResolvedValue({ data: newProduct, error: null }),
    })),
  },
}));

// Integration tests: use REAL Supabase test project
const supabase = createClient(TEST_SUPABASE_URL, TEST_SUPABASE_ANON_KEY);
```

## Stripe Webhook Mocking

```ts
function createMockWebhookEvent(type: string, data: object) {
  const payload = JSON.stringify({
    id: 'evt_test_123',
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

## Time Mocking

```ts
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-15T10:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
});
```

## React Query Mocking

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
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
}
```

## Rules

- Mock at boundaries -- external APIs, time, browser APIs
- Don't mock internals -- if you mock the function you're testing, you're testing nothing
- Supabase: mock for unit tests, use real test project for integration tests
- Stripe: use `Stripe.webhooks.generateTestHeaderString()` for webhook tests
- Time: `vi.useFakeTimers()` + `vi.setSystemTime()` for date-dependent logic
- React Query: always provide test QueryClient with `retry: false`
- Reset mocks in `afterEach` -- stale mocks cause flaky tests
- If you need 10+ mocks for one test, the code is too coupled -- refactor first
- Cross-references: `global/testing-strategy`, `global/test-data-management`, `global/ai-assisted-testing`
