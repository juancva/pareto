# Mobile Tests

Unit and component tests for `apps/mobile` using Jest + RNTL.

## Run

```bash
pnpm --filter @blueprint/mobile test          # All tests
pnpm --filter @blueprint/mobile test:watch    # Watch mode
pnpm --filter @blueprint/mobile test:ci       # CI with coverage
```

## Structure

```
__tests__/
  auth/           # Login, sign-up, forgot-password, OAuth
  account/        # Profile edit
  notifications/  # Push registration, notification bell
__mocks__/
  @blueprint/db.ts      # Supabase client mock
  expo-secure-store.ts  # In-memory key-value store
  expo-notifications.ts # Permission and token stubs
  expo-router.ts        # Navigation mocks
  ...                   # Other native module mocks
```

## Adding tests

1. Create `__tests__/{feature}/{name}.test.tsx`
2. If a new native module needs mocking, add `__mocks__/{module}.ts`
3. Import source code normally; Jest auto-resolves mocks from `__mocks__/`

## Accessing mock internals

```tsx
import { createClient } from "@blueprint/db";

const mockClient = (createClient as jest.Mock)();
const mockAuth = mockClient.auth;
mockAuth.signInWithPassword.mockResolvedValueOnce({ data: {...}, error: null });
```

## Priority tiers

| Tier | What | Gate |
|------|------|------|
| P0 | Auth flows, push registration | Deploy gate |
| P1 | Account, business logic | PR gate |
| P2 | UI states, edge cases | Periodic |
