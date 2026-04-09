# Jest / RNTL Setup — Deferred (Phase 5)

Colocated Jest + React Native Testing Library tests were deferred during Wave 3
Phase 5 (auth screens) to preserve implementation budget and avoid React 19 peer
conflicts with `jest-expo`.

## Blocker

- Expo SDK 55 ships `jest-expo` with a peer range that has known conflicts
  against React 19.2 (the version pinned by Expo SDK 55 itself).
- `@testing-library/react-native` + `jest-expo` + `react-test-renderer@19` is
  the supported matrix in SDK 55, but install attempts during Phase 5 risked
  destabilizing the lockfile. We capped install attempts at 2 per orchestrator
  budget and moved on.

## What's missing

- `jest.config.js`
- `jest.setup.ts`
- `devDependencies`: `jest`, `jest-expo`, `@testing-library/react-native`,
  `@testing-library/jest-native`, `react-test-renderer`
- `test` script in `apps/mobile/package.json`
- Colocated `*.test.tsx` files for auth screens, form primitives, auth-context

## Follow-up (Phase 6 or dedicated chore)

1. `cd apps/mobile && npx expo install jest-expo jest @testing-library/react-native @testing-library/jest-native react-test-renderer --dev`
2. Add `jest.config.js` using the `jest-expo` preset
3. Write smoke tests for: `LoginScreen`, `SignUpScreen`, `ForgotPasswordScreen`,
   `UpdatePasswordScreen`, `FormInput` (invalid prop), `auth-context` (session
   state transitions)
4. Wire `pnpm --filter @blueprint/mobile test` into the root CI workflow
5. Delete this file

## Current coverage

- Validators (Zod schemas): covered by `@blueprint/validators` Vitest suite
- Hooks: covered by `@blueprint/hooks` Vitest suite
- Screens + native auth context: **not covered** until this follow-up lands
