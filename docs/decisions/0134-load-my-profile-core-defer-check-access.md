# ADR-0134: loadMyProfile core; checkAccess ladder unification deferred

**Status:** Accepted (design approved 2026-06-11; implementation pending)
**Date:** 2026-06-11
**Cross-ref:** ADR-0071 (server-action defense-in-depth), ADR-0129 (role-in-JWT claim routing), `agent-os/standards/global/server-actions-security.md`

## Context

Three call sites load `get_my_profile` with divergent handling: `lib/auth/guards.ts` (redirect error mode, try/catch, log source `auth/guards`), `lib/auth/action-guards.ts` (ActionError mode, different log source, different cast style), and `lib/auth/redirect-by-role.ts` (silent 3s-timeout fallback, no logging, third cast style). The 2026-06-09 architecture review flagged this as a deepening candidate, with an open question: also unify the full access ladder (session -> active profile -> role) duplicated between `guards.ts` and `action-guards.ts` into a `checkAccess(level): Granted | Denied(reason)` core?

## Decision

1. **Build `loadMyProfile()`** as the single module that calls the RPC, casts once, and classifies the outcome as a discriminated result: `{ ok: true, profile } | { ok: false, reason: "rpc_failed" | "no_profile", detail }`. Constraints crystallised in design:
   - **Client-safe** (no `server-only` imports): `redirect-by-role` runs in the browser (`login-form.tsx`), so the core must not import `lib/logging`. The core returns failure detail; each server adapter does its own one-line `logError` (the per-adapter source string is signal, not drift).
   - The 3s timeout stays OUTSIDE the core (composition: `redirect-by-role` wraps the call in its own `Promise.race`, per ADR-0129 "never delay login").
   - The `is_active` policy stays OUTSIDE the core (loading a profile and judging deactivation are separate responsibilities).
2. **Defer `checkAccess()`.** The residual ladder after `loadMyProfile` lands is ~6 explicit lines per guard file, with error modes that differ BY DESIGN (pages redirect, actions return `ActionError`). No policy drift between the two ladders has been observed; all observed divergence (casts, error taxonomy, logging shape) is resolved by the load core.

## Consequences

- Future architecture reviews should NOT re-suggest a `checkAccess`/guard-ladder unification unless real drift between `guards.ts` and `action-guards.ts` policy chains (check order, denial semantics) is demonstrated. That drift is the reopening signal, and `loadMyProfile` is the foundation it would build on.
- The explicit per-surface ladders remain as teaching exemplars for forks (page guard vs action guard error modes).
