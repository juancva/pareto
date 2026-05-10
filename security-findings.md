# Security Findings

Last reviewed: 2026-05-07 (re-audit) | Reviewer: security-reviewer (opus) | Branch: feat/adr-0082-audit-deferral

| ID | Severity | Domain | File:Line | Description | Status | Fixed In |
|----|----------|--------|-----------|-------------|--------|----------|
| audit:server-actions.ts:logadminaction_unguarded | P1 | Audit/Auth | apps/web/lib/admin/server-actions.ts:20-41 | logAdminAction is `'use server'` exported with no admin guard, no Zod validation on action/entityType/entityId/before/afterData; any authenticated user can invoke it directly via Server Action HTTP endpoint and inject fake admin-action audit rows attributed to themselves | Fixed | working tree (commit pending) |
| audit:server-actions.ts:logauthevent_no_zod | P2 | Audit | apps/web/lib/auth/server-actions.ts:33-48 | logAuthEvent server action accepts type:AuthEventType from client without runtime validation; TS types do not validate at the network boundary; any authenticated user can pass arbitrary action strings into audit_logs (entityType is hardcoded "auth", so blast radius limited to fake auth events) | Fixed | working tree (commit pending) |
| email:email.ts:two_adapters_drift_recipient_filter | P2 | Integration/Email | supabase/functions/_shared/email.ts:24-31 vs apps/web/lib/email/index.ts:38 | Deno shim added empty-recipient filter (returns EMAIL_003) but Node version did not port the same guard; per ADR-0080, both adapters MUST keep the same caller-facing semantics; security/correctness behavior diverges | Fixed | working tree (commit pending) |
| rls:squashed_baseline.sql:anon_grant_on_user_mutation | P3 | RLS/Grants | supabase/migrations/20260505135208_squashed_baseline.sql:4499-4501 (preserved by 20260507154906) | get_my_profile and update_my_profile retain `GRANT ALL TO anon`; anon callers are blocked by internal `auth.uid() IS NULL` check (returns ERRCODE 28000) so no actual privilege escalation, but inconsistent with ADR-0072 anon-revoke direction | Fixed | working tree (commit pending) — migration 20260508003322_revoke_anon_from_profile_rpcs.sql |

## Re-audit verification (2026-05-07)

### P1 audit:server-actions.ts:logadminaction_unguarded — Fixed

Verified in `apps/web/lib/admin/server-actions.ts:1-75`:

- `ADMIN_AUDIT_ACTIONS` whitelist defined with exactly the 5 admin-only actions: ROLE_CHANGED, USER_DEACTIVATED, USER_REACTIVATED, USER_DELETED, SETTING_UPDATED. Auth-only actions (login/signup/password_changed) correctly excluded so a Zod-bypass cannot poison auth-event audit rows via this function.
- `ADMIN_ENTITY_TYPES` whitelist = USER, SETTING, ORGANIZATION (matches ENTITY_TYPES export).
- `entityId`: `z.string().min(1).max(128)` — non-empty bounded string, prevents zero-length and DoS by oversized payloads.
- Order of operations is correct: Zod parse FIRST (line 47), THEN `requireAdminAction()` (line 56), THEN `logAudit` (line 62). Bonus: this means an unauthenticated/non-admin caller sending malformed input never reaches the auth guard, but the guard still runs on valid-shape input. No bypass.
- `userId` comes from `ctx.user.id` (server-derived, line 63). Test "uses ctx.user.id, ignoring any client-supplied userId" (test:74-84) confirms attacker-supplied userId is stripped by the schema and overwritten by the guard context. Verified.
- Function returns `Promise<void>` (line 46). All error paths use `void logError(...)` and return early; no `throw` reaches the caller. Fire-and-forget contract preserved.
- `beforeData` / `afterData` use `z.record(z.string(), z.unknown()).optional()` — accepts arbitrary JSON object content but rejects scalars/arrays. Acceptable: these are diff payloads where shape varies by action. Risk of stuffing huge JSON exists at the Postgres `jsonb` layer, not here; not a regression because the original implementation accepted the same.

Tests in `apps/web/tests/unit/admin/log-admin-action.test.ts`:
- Mocks `requireAdminAction` (line 17-19) — confirmed.
- Admin-guard tests: "calls requireAdminAction before writing" (line 54), "does NOT call logAudit when forbidden" (line 61), "uses ctx.user.id ignoring client-supplied userId" (line 74).
- Zod tests: "rejects unknown action" (line 88), "rejects unknown entityType" (line 102), "rejects empty entityId" (line 110), "rejects non-object input" (line 118).
- Fire-and-forget tests: "does NOT throw when logAudit throws" (line 171), "does NOT throw when requireAdminAction itself throws" (line 189).

Coverage matches the P1 fix surface 1-for-1.

### P2 audit:server-actions.ts:logauthevent_no_zod — Fixed

Verified in `apps/web/lib/auth/server-actions.ts:15-63`:

- `authEventTypeSchema` declared as `z.enum([...])` with the 8 valid event types (line 16-25).
- `AuthEventType` type now derived from the schema via `z.infer<>` (line 26) — single source of truth.
- Function signature changed to `(type: unknown)` (line 39).
- Zod `safeParse` runs first (line 40). On failure: `void logError("logAuthEvent", "invalid_input", { received: typeof type })` and silent return. The logged context is bounded (`typeof` only, no raw value) so no PII or attacker payload leaks into logs.
- The 8 valid event types still flow unchanged through `logAudit` and `logAnalytics` (lines 52-57).

Test `apps/web/tests/unit/auth/server-actions.test.ts:222-235` "rejects unknown event-type strings without writing audit rows (P2 security)" exists and asserts no audit/analytics row written + logError called. Plus "rejects non-string input" (line 237) covers numeric/null. Verified.

### P2 email:email.ts:two_adapters_drift_recipient_filter — Fixed

Verified parity:

- `apps/web/lib/email/index.ts:43-53`: Node version filter present. Uses `(r) => typeof r === "string" && r.trim().length > 0` (slightly stricter than Deno's `(r) => r && r.trim().length > 0`; Node version explicitly rejects non-string entries). Returns same `{ code: "EMAIL_003", message: "Invalid recipient." }`. Same `void logError("email", "sendEmail called with empty recipients", { subject })`.
- `supabase/functions/_shared/email.ts:40-48`: Deno version unchanged (filter already present per prior fix). Same EMAIL_003 / same message / same logger call.
- ADR-0080 cross-reference comments present in JSDoc of BOTH files (Node lines 5-10, Deno lines 6-10).

Guard order matches: filter → empty check → dev fallback → API call. Behavior identical for caller. The Node version's `typeof r === "string"` extra guard is a defense-in-depth improvement that does NOT cause caller-facing divergence (Deno would also reject non-strings via `r && r.trim().length > 0` because `null/undefined/false/0` fail the truthy check; only edge case where they differ is `r = "  "` which BOTH reject because both call `.trim().length > 0`). Functional parity preserved.

### P3 rls:squashed_baseline.sql:anon_grant_on_user_mutation — Fixed

Verified in `supabase/migrations/20260508003322_revoke_anon_from_profile_rpcs.sql`:

- REVOKE EXECUTE FROM PUBLIC on both functions (lines 19, 32). Comment header (lines 8-13) explains why FROM PUBLIC matters: PUBLIC is the implicit grant default; REVOKE FROM anon alone is a no-op while PUBLIC retains EXECUTE.
- REVOKE EXECUTE FROM anon explicit too (lines 20, 34). Defense-in-depth so anon shows up cleanly in `pg_proc.proacl` audits, not just transitively via PUBLIC.
- `authenticated` and `service_role` not touched. Their explicit grants (from the baseline) remain.

Live verification via `has_function_privilege` against the running local DB:

```
anon_get: false             authenticated_get: true             service_role_get: true
anon_update: false          authenticated_update: true          service_role_update: true
```

Migration applied cleanly. No legitimate caller broken (web app uses `authenticated`, edge functions use `service_role`).

## Regression check

Looked for new vulnerabilities introduced by the fixes. None found.

| Possible regression | Result |
|---|---|
| Zod schema accidentally widens attack surface | No. `ADMIN_AUDIT_ACTIONS` is a strict subset of `AUDIT_ACTIONS` (5 of 11). Auth-only actions (login/signup/password_changed) are explicitly excluded so even an admin cannot use `logAdminAction` to inject auth-event rows; that path stays exclusive to `logAuthEvent`. `entityId` is bounded (`max(128)`) so no oversized-payload DoS via the audit channel. |
| `requireAdminAction` wrapper exposes new error paths | No. New error paths are: (1) auth guard returns `ActionError` -> `logError("forbidden")` and silent return; (2) guard itself throws -> caught by outer `try/catch` -> `logError` and silent return. Both honor the fire-and-forget contract. Test "does NOT throw when requireAdminAction itself throws" (test:189) covers this. No `ActionError` content escapes to caller. |
| REVOKE FROM PUBLIC breaks legitimate caller | No. Live `has_function_privilege` checks confirm `authenticated` and `service_role` retain EXECUTE on both functions. Web app calls go through `authenticated` (cookie session) and edge functions through `service_role`. `anon` was already runtime-blocked by `auth.uid() IS NULL` checks, so removing the dormant grant has no behavioral impact on legitimate flows. |
| Email recipient filter introduces DoS via whitespace-only `{ to: "  " }` | No. Both versions call `.trim().length > 0` on each recipient. Whitespace-only inputs are filtered out, then the empty-array branch returns EMAIL_003 immediately. No outbound API call is made, so no upstream amplification. Logging context is bounded to `{ subject }`, no PII leak. |
| New `logError` calls leak sensitive info | No. Audited each new logError invocation: <br> - `logAdminAction` "invalid_input" logs only `issues.path` + Zod `code` (no values). <br> - `logAdminAction` "forbidden" logs only `reason` (the static string `"forbidden"`). <br> - `logAdminAction` catch logs `err.message` + `action` (the validated whitelist value). No raw input echoes. <br> - `logAuthEvent` "invalid_input" logs only `typeof type` (no value). <br> - Email "empty recipients" logs only `subject` (subject is operator-controlled, not attacker-controlled). |
| Schema changes break existing callers | No. Existing call sites in `lib/actions/admin/*` already pass `{ action, entityType, entityId, beforeData?, afterData? }` matching the new schema. Test suite (528/528) and typecheck (clean) confirm no break. |

## Database Security Advisors

No new advisor-level findings introduced by the migration. The new migration is grant-only (no policy or table changes).

## Verdict

| Issues | Verdict | Action |
|--------|---------|--------|
| 0 P0, 0 P1, 0 P2, 0 P3 (all Fixed) | **Approve** | All Open findings resolved. No regressions. Ready to merge. |

## Verification Checklist

- [x] All files with Open findings were re-reviewed (4 source files + 2 test files + 1 migration)
- [x] All checklist categories relevant to the findings were re-evaluated (auth guards, Zod validation, two-adapters parity, RLS/grants)
- [x] All P0 and P1 findings are Fixed
- [x] Fixed code was checked for regressions (no new vulnerabilities introduced — see Regression Check table above)
- [x] `security-findings.md` is updated with current Status for every finding

## Sign-Off

```
SECURITY REVIEW SIGN-OFF
Date: 2026-05-07 (re-audit) | Reviewer: security-reviewer (opus)
Scope: 4 Open findings re-audited (1 P1, 2 P2, 1 P3) | Branch: feat/adr-0082-audit-deferral
Findings: 0 P0 open, 0 P1 open, 0 P2 open, 0 P3 open
Status: All previously-Open findings Fixed. No regressions detected. No new findings introduced by the fixes.
Tests: 528/528 pass | Lint: 0 errors | Typecheck: clean | DB grants verified (anon=false, authenticated=true, service_role=true).
Approved for commit and merge.
```
