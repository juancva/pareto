# Wave 3 — Phase 5: Auth Parity (TDD critical)

> **Pre-verified (do not rediscover):**
> - All 4 schemas ALREADY EXIST in `packages/validators/src/password-schemas.ts`: `loginSchema`, `signUpSchema`, `forgotPasswordSchema`, `updatePasswordSchema`. Import via `@blueprint/validators`. Do NOT recreate. Task 5.0 (schemas + web refactor) is SKIPPED; start at 5A.
> - **Mobile infra from Phase 3 already in place (verify, do not rebuild):** `@blueprint/db` resolves to `packages/db/src/client.native.ts` with expo-secure-store; auth-context provider wired in `apps/mobile/src/app/_layout.tsx`; `EXPO_PUBLIC_SUPABASE_*` env vars in `apps/mobile/.env.local`; `app.json` scheme configured for deep linking; `eas.json` has `development` profile. If any is missing, STOP and flag before coding.
> - **Merge order: this worktree merges to dev FIRST, then wave3-push. Phase 8B/C runs after both.** Expect additive `apps/mobile/package.json` conflict on the second merge (wave3-push rebases). Worktree safety: `agent-os/standards/global/worktree-safety.md`.
> - Project `CLAUDE.md` auto-loads in this worktree and already covers: monorepo structure, 5 Supabase client variants, mobile env prefix, runtime decision matrix, quality gates. Read it, do not duplicate.

**Plan:** `~/.claude/plans/binary-snacking-eich.md` (Worktree A section)
**Branch:** `feat/wave3-phase5-auth`
**Agent:** `mobile-builder` (opus if available)
**Runtime target:** Expo Dev Client (auth + expo-secure-store + OAuth PKCE require native keychain)
**SDK baseline:** Expo SDK 55.0.12 (already installed; no bump)
**Review tier:** `heavy` (auth forced per interleaved-verification rule)

## First actions (in order)

1. `/agent-os:inject-standards` — load: `frontend/react-native-patterns`, `frontend/nativewind-conventions`, `frontend/expo-router-patterns`, `frontend/expo-dev-client-vs-go`, `supabase/client-selection`, `global/logging-observability`, `global/worktree-safety`, `global/cross-platform-development`
2. Read the plan section for Phase 5 at `~/.claude/plans/binary-snacking-eich.md` (Worktree A — tasks 5A, 5B, 5C, 5D)
3. Execute tasks in order. One commit per task via `/senior-commit`.

## Skills to load

- `native-auth-flow` (5A primary)
- `scaffold-native-screen` (5A)
- `building-native-ui` (5A forms) — apply Blueprint override: NativeWind + react-native-reusables, margin-free composable
- `native-data-fetching` (5C profile) — override: `@blueprint/hooks` + `CACHE_TIERS`, `toAppError`, `reportError`
- `react-native-best-practices` — atomic state UI-only; shared state in React Query
- `upgrading-expo` (SDK 55 reference only, no bump)
- `expo-dev-client` (verify `eas.json` development profile)

## Tasks

### 5A: Email/password screens (TDD)
Files under `apps/mobile/src/app/(auth)/`:
- `login.tsx` — real impl, `react-hook-form` + `@blueprint/validators#loginSchema`, `@blueprint/db` client, `supabase.auth.signInWithPassword`. Loading/error/disabled states. `Pressable` not `TouchableOpacity`.
- `sign-up.tsx` — `signUpSchema`, `supabase.auth.signUp`, email-confirmation-disabled path matches web.
- `forgot-password.tsx` — NEW, `resetPasswordForEmail` with deep-link `blueprint://update-password`.
- `update-password.tsx` — NEW, catches deep link, `supabase.auth.updateUser({ password })`.
- `apps/mobile/src/components/forms/{form-field,form-input,form-error}.tsx` — shared primitives on react-native-reusables + NativeWind. Margin-free.
- `apps/mobile/src/lib/observability/index.ts` — NEW, minimal `reportError`/`trackEvent` (console.error initially; PostHog later).

**TDD prereq (do FIRST):** install `@testing-library/react-native`, `jest-expo`, `react-test-renderer` as devDeps in `apps/mobile`. Add minimal `jest.config.js` extending `jest-expo/universal`. Write tests BEFORE impl.

**Tests (colocated `*.test.tsx`):** email+password validation, submit success, submit error, disabled during pending, token persisted to `expo-secure-store` (mocked).

**Rule enforcement:** `mobile-auth-pattern` (no `@supabase/ssr`, no `next/headers`, no `localStorage`). `monorepo-import-guard`. `expo-env-prefix`.

### 5B: OAuth PKCE (Apple + GitHub)
- `apps/mobile/src/lib/auth/oauth.ts` — PKCE helper wrapping `expo-auth-session` + `expo-web-browser`. `signInWithApple()`, `signInWithGitHub()`.
- Install `expo-crypto` via `npx expo install expo-crypto`. `expo-auth-session ~55.0.5` and `expo-web-browser ~55.0.13` already present.
- Security: `codeChallengeMethod = S256`, validate `state`, never log tokens, errors → `reportError`.
- Tests: mock `expo-auth-session`, verify PKCE params, state mismatch rejected, cancel path.

### 5C: Profile management
- `apps/mobile/src/app/(app)/account.tsx` — replace placeholder with real form using `useProfile()` + `useUpdateProfile()` from `@blueprint/hooks`. Optimistic update semantics match web.
- `apps/mobile/src/lib/storage/avatar.native.ts` — NEW, `expo-image-picker` upload to Supabase Storage. Install via `npx expo install expo-image-picker`.
- Verify `AppState` token refresh already wired in auth-context from Phase 3; extend if not.

### 5D: Phase-close
- One commit per task via `/senior-commit`.
- Smoke checkpoint: `pnpm --filter @blueprint/mobile tsc && pnpm --filter @blueprint/mobile test && pnpm --filter @blueprint/validators test`. Manual: Dev Client login iOS sim.
- `review_tier: heavy` → run `/full-review-loop` on the diff.
- Update `docs/architecture/monorepo/migration-playbook.md` → Phase 5 section + findmyhome scope-mapping notes.
- Update `docs/product/app-snapshot.md` capabilities.
- Update `docs/product/template-capabilities.md` (mobile auth: email/password, OAuth PKCE, profile management, avatar upload). Verify counts.
- Update root `README.md` "What You Get" section if mobile auth crosses a milestone.

## Files to read first

1. `~/.claude/plans/binary-snacking-eich.md` (Worktree A full section)
2. `apps/mobile/src/app/(auth)/login.tsx` (current placeholder)
3. `packages/db/src/client.native.ts`
4. `packages/validators/src/password-schemas.ts` (schemas + type aliases already present)
5. `apps/web/app/(auth)/login/page.tsx` (web parity reference)

## Key decisions

- Dev Client mandatory (not Expo Go) — decision matrix: auth flow + secure-store.
- Forms on react-native-reusables + NativeWind, margin-free, composable via parent `flex-col gap-*`.
- TDD for all auth logic (tests before impl).
- PKCE S256 for OAuth, never log tokens.
- `@blueprint/db` client (platform-resolved, uses expo-secure-store on native).
- No business logic in UI; hooks from `@blueprint/hooks` handle state.

## Constraints

- DO NOT touch `supabase/migrations/**` or `supabase/functions/**` (worktree B owns).
- DO NOT touch `apps/mobile/src/app/(app)/_layout.tsx` (worktree B wires the bell).
- Both worktrees will modify `apps/mobile/package.json`. First to merge wins; this worktree rebases if needed.
- Quality gates before merge: `npx tsc --noEmit`, `pnpm lint`, `pnpm --filter @blueprint/mobile test`, `pnpm --filter @blueprint/validators test`, then `/full-review-loop` tier heavy.
- Commit-per-task. No batching.

## Success criteria

- `apps/mobile` tsc + lint pass with 0 new errors.
- All new tests green (auth screens, OAuth helper, account).
- Manual: Dev Client login + signup + forgot-password round-trip on iOS sim.
- `mobile-auth-pattern` rule: 0 violations.
- Migration playbook updated with Phase 5 + findmyhome notes.
