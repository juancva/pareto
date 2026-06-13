---
TITLE: Testing Strategy
AI_CONTEXT: Load when adding tests, choosing a test gate, or evaluating coverage. Cross-cutting reference for P0/P1/P2 tiers, commands, and known gaps. Each feature's overview links here instead of duplicating tier definitions.
DEPENDENCIES:
  - ../decisions/0019-progressive-testing-strategy.md
  - ../decisions/0021-qa-tool-hierarchy.md
  - ../architecture/technical-inventory/test-coverage-matrix.md
  - ../product/app-snapshot.md
TECH: [domain, nextjs, supabase]
STATUS: active
---

# Testing Strategy

How this template gates code by test priority. Pareto-style: 80% of regression risk caught with the smallest test suite that still catches it. Per ADR-0019.

## Quick reference

| Tier | Command | Scope | Gate |
| ---- | ------- | ----- | ---- |
| P0 (critical) | `pnpm test:critical` | `apps/web/tests/unit/auth/` + `apps/web/tests/unit/security/` | Pre-deploy. Must pass on `main`. |
| P1 (PR) | `pnpm test:pr` | All `apps/web/tests/unit/` | Pre-merge to `dev`. |
| CI (subset) | `pnpm test:ci` | `auth/` + `rpcs/` + `logging/` | CI smoke; cheaper than `:pr`. |
| Full | `pnpm test:all` | Everything under `apps/web/tests/` | Optional pre-release sweep. |
| Package | `turbo run test` (root `pnpm test`) | `apps/**` + `packages/**` via Turbo | Local development. |

Counts (2026-05-18): 72 test files (39 in `apps/web/tests/unit/`, 19 across `packages/*`, 14 in `apps/mobile/`).

## Tier definitions

### P0 (critical, deploy gate)

A regression here breaks the product for every user or opens a security hole. Tests live in `apps/web/tests/unit/auth/` and `apps/web/tests/unit/security/`. Touched whenever auth flow, RLS contract, rate limit, or `SECURITY DEFINER` grant changes. Failing P0 blocks the deploy.

### P1 (PR gate)

Domain logic that, if broken, ships a bug to users but does not corrupt data or bypass auth. Anything under `apps/web/tests/unit/` except the P0 dirs. Run via `pnpm test:pr` before merging `feat/*` into `dev`.

### CI (cheap smoke)

`pnpm test:ci` runs `auth/` + `rpcs/` + `logging/`. Faster than `:pr`, used in CI when full PR suite would slow the pipeline. PR review still expects `:pr` locally; CI catches the worst regressions.

### Full

`pnpm test:all` is the everything-pass. Use before a release branch or after a refactor that touches multiple domains.

## Test layout

```
apps/web/tests/unit/         39 files: auth, security, rpcs, logging, hooks, components, ...
packages/<name>/__tests__/   19 files: hooks (6), validators (2), utils (4), storage (7)
apps/mobile/__tests__/       14 files: auth, navigation, storage
supabase/                    Edge Function smoke via `pnpm test:edge` (where present)
```

The test-coverage matrix at `docs/architecture/technical-inventory/test-coverage-matrix.md` is the per-file index. Check before adding a new test to avoid duplicating a fixture.

## Adding a feature to the right gate

1. Touches auth, session, OAuth, RLS, `SECURITY DEFINER` function, rate limit, or webhook signature verification, place the test under `apps/web/tests/unit/auth/` or `tests/unit/security/`. It runs in P0.
2. Touches an RPC, a hook, a server action, a domain validator, a logging path, or a route handler that is not security-critical, place under `apps/web/tests/unit/<domain>/`. It runs in P1.
3. Touches a `packages/*` module (hook, validator, utility, storage adapter), the test lives next to the source in `packages/<name>/__tests__/`. Runs via Turbo (`pnpm test`), not via P0/P1 (see DEBT-016 below).
4. Touches mobile, the test goes in `apps/mobile/__tests__/`. Run via `pnpm test:mobile`. Not in `:pr` or `:critical`.

## Known gaps

Tracked as `BUG-003`..`BUG-005` and `DEBT-016` in `docs/product/app-snapshot.md` App Health. Listed here for context:

- BUG-003: `apps/web/app/api/ai/chat/route.ts` has zero unit or integration coverage. The route streams Vercel AI SDK output and the chat UI is a placeholder, but the route is wired and reachable. Any fork that turns it on inherits an untested surface.
- BUG-004: RLS is verified by mocked-RPC unit tests (`apps/web/tests/unit/rpcs/core-rpcs.test.ts`), not by a real Supabase smoke. A policy regression that still parses and shapes correctly will pass `:pr`. Storage Edge Functions have an integration test gated behind `SUPABASE_INTEGRATION=1` (`packages/storage/src/_internal/edge-functions.integration.test.ts`) as a model for what the other domains lack.
- BUG-005: OAuth callback (`apps/web/app/(auth)/callback/route.ts`) has unit coverage but no end-to-end test. The full Google/Github redirect, PKCE exchange, and session cookie set is not exercised by any automated browser run. ADR-0021 nominates `agent-browser` as the primary E2E tool; nothing is wired yet.
- DEBT-016: `pnpm test:critical` does not include `packages/`. A regression in `useProfile`, `validate-password`, or `compress-image` passes the deploy gate. The current workaround is local `pnpm test` (which Turbo wires through every package). The fix is either: (a) extend `apps/web` `test:critical` to invoke critical package suites, or (b) add `pnpm test:critical` scripts to each package and aggregate via Turbo (`turbo run test:critical`).

## Related

- ADR-0019: Progressive Testing Strategy (rationale for P0/P1/P2 tiers and why E2E lives in a later phase).
- ADR-0021: QA Tool Hierarchy (when to reach for `agent-browser`, `visual-qa`, `web-qa`).
- `docs/architecture/technical-inventory/test-coverage-matrix.md`: per-file coverage matrix.
- `~/.claude/skills/standards/reference/code-quality.md`: how review loops keep tests honest.
