---
TITLE: Test Coverage Matrix
AI_CONTEXT: Check before adding tests to avoid duplication. Track test priority and coverage.
DEPENDENCIES: []
TECH:
  - nextjs
  - supabase
STATUS: active
---

# Test Coverage Matrix

Test framework: **Vitest** (configured in Phase 1B). Config: `vitest.config.ts`. Setup: `vitest.setup.ts`. Test client helper: `tests/utils/supabase-test-client.ts`.

Run: `pnpm test` (watch mode) or `pnpm test --run` (CI/single pass).

## Unit Tests (P0 — Auth/Security)

| Test File              | What It Tests                                                                                                                                                                  | Priority | Status | File                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ------ | -------------------------------------- |
| `route-guards.test.ts` | Server-side auth guards — `requireAuth()` redirect on no session, `requireActiveUser()` deactivation redirect, `requireRole()` role mismatch redirect, successful pass-through | P0       | pass   | `tests/unit/auth/route-guards.test.ts` |

## Unit Tests (P1 — Business Logic)

| Test File               | What It Tests                                                                                                                                           | Priority | Status | File                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------ | ------------------------------------------------ |
| `logging.test.ts`       | Server-side logging module — each of 7 functions calls correct RPC with expected params; failed RPC does NOT propagate (logging never crashes app flow) | P1       | pass   | `tests/unit/logging/logging.test.ts`             |
| `core-rpcs.test.ts`     | Core RPC response shape and error handling — `get_my_profile`, `get_app_settings` hook integration at module boundary                                   | P1       | pass   | `tests/unit/rpcs/core-rpcs.test.ts`              |
| `avatars.test.ts`       | Storage utilities — `uploadAvatar()` compression + upsert, `removeAvatar()` no-op behavior, `getAvatarPublicUrl()` path construction; 7 tests           | P1       | pass   | `tests/unit/storage/avatars.test.ts`             |
| `send-email.test.ts`    | Email infrastructure — `sendEmail()` dev fallback (no API key), successful send via Resend mock, error handling and integration_logs logging            | P1       | pass   | `tests/unit/email/send-email.test.ts`            |
| `notifications.test.ts` | Notification utilities — `createNotification()` service_role RPC call, fire-and-forget error swallowing, param mapping                                  | P1       | pass   | `tests/unit/notifications/notifications.test.ts` |

## Unit Tests (P2 — Utilities)

| Test File          | What It Tests                                                                                                                                                                   | Priority | Status | File                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------ | ----------------------------------- |
| `initials.test.ts` | `getInitials()` 5-level fallback cascade — first+last, first-only 2 chars, first-only 1 char, last-only, email fallback, undefined/"U" fallback; 13 tests, 100% branch coverage | P2       | pass   | `tests/unit/utils/initials.test.ts` |

## Unit Tests (Phase 16 — Admin Portal)

| Test File            | What It Tests                                                                                                                                                       | Priority | Status | File                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------ | ------------------------------------- |
| `admin-rpcs.test.ts` | Admin RPC contracts — `deactivate_my_account`, `deactivate_user`, `reactivate_user`, `get_admin_users` call shapes, parameter types, and pagination shape; 53 tests | P0       | pass   | `tests/unit/admin/admin-rpcs.test.ts` |

## E2E Tests

Not yet configured. Planned: Phase 3F (Playwright).

## Priority Levels

- **P0:** Security, auth, payments — must never break
- **P1:** Business logic, state transitions, webhooks
- **P2:** UI, edge cases, nice-to-have coverage

## Related Standards

- See `agent-os/standards/global/testing-strategy.md`
- See `agent-os/standards/global/mocking-strategy.md`
- See `agent-os/standards/global/testing-file-organization.md`
