# Mobile Testing Strategy

**Rule:** Use a three-tier test pyramid for React Native / Expo. P0 (Maestro + RNTL) blocks EAS builds, P1 (RNTL + Jest) blocks PR merge, and P2 (Maestro + RNTL) runs in weekly CI. Never ship with failing P0 tests.

## GOOD / BAD

```yaml
# BAD: test file placed at project root with no domain organization
# test-login.yml

# GOOD: Maestro flow organized by domain under .maestro/flows/
# .maestro/flows/auth/auth-sign-in.yml
appId: com.blueprint.app
---
- launchApp
- tapOn: "Email"
- inputText: "test@example.com"
- tapOn: "Password"
- inputText: "password123"
- tapOn: "Sign In"
- assertVisible: "Dashboard"
```

```tsx
// BAD: inline mock data over 5 lines pollutes test readability
test('renders profile', () => {
  const user = { id: '1', name: 'Alice', email: 'alice@example.com', role: 'admin', ... };
  render(<ProfileCard user={user} />);
});

// GOOD: fixtures in __tests__/fixtures/ keep tests readable
import { mockUser } from '@/__tests__/fixtures/users';
test('renders profile', () => {
  render(<ProfileCard user={mockUser} />);
});
```

## Test Tiers

| Tier | Scope | Gate | Tools |
|------|-------|------|-------|
| **P0** | Auth, payments/subscriptions, critical navigation | Blocks EAS build | Maestro + RNTL |
| **P1** | Business logic, form validation, data hooks | Blocks PR merge | RNTL + Jest |
| **P2** | Edge cases, offline behavior, a11y | Weekly CI run | Maestro + RNTL |

## E2E: Maestro (Default)

Declarative YAML flows live in `.maestro/` at the app root. Cross-platform (iOS + Android), zero native build required for flow authoring.

```yaml
# .maestro/flows/auth-login.yml
appId: com.blueprint.app
---
- launchApp
- tapOn: "Email"
- inputText: "test@example.com"
- tapOn: "Password"
- inputText: "password123"
- tapOn: "Sign In"
- assertVisible: "Dashboard"
```

**P0 flows to maintain:**
- `auth-sign-in.yml` — email/password login
- `auth-sign-up.yml` — registration + email confirmation
- `subscription-purchase.yml` — sandbox purchase flow (requires Dev Client)
- `tab-navigation.yml` — bottom tab smoke test

Run locally: `maestro test .maestro/flows/auth-login.yml`
Run all: `maestro test .maestro/flows/`

## Unit/Component: React Native Testing Library

```tsx
// __tests__/components/LoginForm.test.tsx
import { render, fireEvent, waitFor } from '@testing-library/react-native'
import { LoginForm } from '@/components/auth/LoginForm'

test('shows error on invalid email', async () => {
  const { getByPlaceholderText, getByText } = render(<LoginForm />)
  fireEvent.changeText(getByPlaceholderText('Email'), 'not-an-email')
  fireEvent.press(getByText('Sign In'))
  await waitFor(() => expect(getByText('Invalid email')).toBeTruthy())
})
```

## File Organization

```
apps/mobile/
├── __tests__/
│   ├── components/       # Component render tests
│   ├── hooks/            # Custom hook tests (renderHook)
│   └── utils/            # Pure function tests
└── .maestro/
    └── flows/            # E2E YAML flows
        ├── auth/
        ├── navigation/
        └── payments/
```

Colocation rule: unit tests live in `__tests__/` adjacent to source; E2E flows in `.maestro/flows/` organized by domain.

## CI Integration

```yaml
# .github/workflows/mobile-test.yml (excerpt)
- name: P0 unit tests (EAS build gate)
  run: pnpm --filter @blueprint/mobile test:critical

- name: P1 unit tests (PR gate)
  run: pnpm --filter @blueprint/mobile test:pr

# P2 flows run in weekly scheduled job via Maestro Cloud or local runner
```

**Test script naming** (matches global standard `global/test-scripts`):

| Script | Command | Gate |
|--------|---------|------|
| `test:critical` | P0 tests only | EAS build |
| `test:pr` | All unit tests | PR merge |
| `test:ci` | P0 + key P1 | CI push |
| `test:all` | Full suite + E2E | Weekly |

## Mocking Strategy

- **Supabase:** mock `@blueprint/db` module — return fixture data, never hit real DB
- **RevenueCat SDK:** mock `react-native-purchases` — use sandbox entitlement fixtures
- **Expo modules:** mock via `jest.mock('expo-secure-store')` etc.
- **Navigation:** wrap with `NavigationContainer` in tests; use `jest-expo` preset

## Rules

- P0 tests block EAS build; never ship with failing P0
- P1 tests block PR merge; always fix before requesting review
- Maestro flows must run on both iOS and Android simulators before P0 promotion
- No `console.log` in test files — use `debug()` from RNTL
- Fixtures in `__tests__/fixtures/`; no inline mock data over 5 lines

## See also

- `agent-os/standards/frontend/expo-router-error-boundaries.md` — error boundary screens require P0 Maestro flows
- `agent-os/standards/frontend/mobile-offline-sync.md` — P2 offline behavior tests
- `agent-os/standards/integrations/push-notifications-expo.md` — push notification test coverage (sandbox receipts)
