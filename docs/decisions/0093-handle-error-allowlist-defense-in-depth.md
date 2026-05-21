---
title: handleError uses an allowlist of user-facing messages
status: accepted
date: 2026-05-17
tags: [security, error-handling, info-disclosure]
supersedes: []
superseded-by: []
---

# 0093: handleError uses an allowlist of user-facing messages

## Context

`packages/db/src/errors.ts` exports a small family of error mappers (`toAppError`, `toAuthError`, `handleAuthError`, `handleError`) used by every web and mobile form catch block. Iter-3 of the polish-template workflow ran `/full-review-loop` against the branch diff and three reviewers (code, security, frontend) independently flagged the same defect: `handleError` returned `err.message` for any `instanceof Error` value, on the trust convention that hooks throw via `toAppError` / `toAuthError`.

Today every consumer hook (`useUpdateProfile`, `useNotifications`, etc.) honors that convention, so no user is currently seeing raw SDK messages. The risk is structural, not present: a future hook that does `throw new Error(error.message)` against a raw `PostgrestError`, a network stack trace, or a Zod parse error with raw input would leak column names, table names, query hints, or PII to UI toasts and inline form errors.

The standard `agent-os/standards/global/error-sanitization.md` says: never expose SQL errors, table names, column names, or stack traces. The previous `handleError` implementation enforced that by convention; the code itself had no guarantee.

## Decision

`handleError` returns `err.message` only when it appears in `USER_FACING_MESSAGES`, a `ReadonlySet<string>` computed at module load from:

```ts
const USER_FACING_MESSAGES: ReadonlySet<string> = new Set([
  FALLBACK_MESSAGE,
  ...Object.values(ERROR_MESSAGES),
  ...Object.values(AUTH_ERROR_MESSAGES),
]);
```

Any `Error.message` not in the set is replaced with `FALLBACK_MESSAGE` and logged via `reportError` for observability. `isAuthError` still short-circuits to `toAuthError(err).message`; the auth path is unchanged.

Forks add new user-facing messages by extending `ERROR_MESSAGES` (PostgREST / RPC) or `AUTH_ERROR_MESSAGES` (Supabase Auth). Bespoke strings in a single hook are NOT allowed; they must enter one of the two maps so the allowlist sees them.

## Alternatives considered

1. **Brand symbol (UserFacingError class).** Tag curated errors with a class or symbol; `handleError` returns `.message` only when the brand is present. Stricter, but requires touching `toAppError` / `toAuthError` AND every place that constructs an Error for user display. Higher refactor cost without a measurable extra benefit over the allowlist.
2. **`isPostgrestError` shape guard.** Detect PostgREST shape and route through `toAppError`. Plugs the specific leak vector but leaves network errors, Zod errors, and other Error subclasses pass through unchanged. Less defensive than the allowlist.
3. **Keep convention-only, document better.** Loses the security guarantee; relies on every future contributor reading the JSDoc and getting it right. Rejected.
4. **Merge `handleAuthError` into `handleError`** (also flagged by code-reviewer). Defers: the two helpers have different trust contracts (`handleAuthError` only sees AuthErrors, while `handleError` sees any throw), and the merger requires updating 5+ call sites without measurable cost. Symmetry is not signal (`feedback-symmetry-is-not-signal.md`).

## Consequences

- All current call sites pass through unchanged: `toAppError` and `toAuthError` already return strings in the allowlist (or `FALLBACK_MESSAGE`), so users see the same humanized copy they saw before this ADR.
- A hook that bypasses the mapping helpers will now show `FALLBACK_MESSAGE` instead of leaking. `reportError` captures the raw error in observability so the dev can debug it.
- Forks that want a new user-facing copy must add a row to `ERROR_MESSAGES` or `AUTH_ERROR_MESSAGES`. This couples message creation to the SSoT, which is the desired outcome.
- The pattern propagates: any new mutation form should use `handleError` rather than rolling its own catch block. The mapper IS the policy.

## Links

- Standard: `agent-os/standards/global/error-sanitization.md`
- Standard: `agent-os/standards/global/auth-ux-copy.md`
- Implementation: `packages/db/src/errors.ts` (commit `7a76d21`)
- Review pass: `/full-review-loop` iter-3 (PR #10)
- Related: ADR-0072 (post-2026-04-12 security review hardening)

## Amendments

### 2026-05-19: Zod parse-error sanitization

The original ADR closed raw `Error.message` leakage through Supabase/PostgREST shapes but did not address `ZodError`. Zod's default messages echo the input value, which can include user-pasted content (`<script>` tags, JSON dumps, sensitive tokens) in UI toasts and inline form errors.

**Fix:** `handleError` now detects `ZodError` by shape (`name === "ZodError"` and `Array.isArray(issues)`) and returns a curated generic message: `"Invalid input. Please check your entries."` The full `ZodError` is preserved in the `reportError` payload (with `context: { type: "ZodError" }`) for observability. Shape-based detection is used to keep `packages/db` dependency-free of zod at runtime.

The Zod guard fires BEFORE the allowlist check to prevent a hypothetical future hook that wraps a Zod parse inside `new Error(zodErr.message)` from slipping through.

**Callers audited (2 real callers of `@pareto/db/errors handleError`):**

- `apps/web/components/account/profile-form.tsx:12` (import)
- `apps/web/components/account/profile-form.tsx:106` (`toast.error(handleError(err))`)
- `apps/web/components/account/profile-form.tsx:144` (`setSubmitError(handleError(err))`)

The 4 grep matches in `apps/web/components/ui/minimal-tiptap/extensions/image/image.ts` are a local function with the same name, NOT imports of `@pareto/db/errors`.

Real callers receive errors from hooks that use `toAppError`/`toAuthError`. The Zod guard is transparent for these callers today: they currently never pass a ZodError. If a future change does, the guard kicks in as intended.

**Change is transparent for all non-Zod errors.** The `USER_FACING_MESSAGES` allowlist is unchanged.

**Tests:** `packages/db/__tests__/errors-zod-sanitization.test.ts` (7 P0 cases: XSS reflection, JSON leakage, observability roundtrip, allowlist regression, fallback regression, shape detection edge cases).
