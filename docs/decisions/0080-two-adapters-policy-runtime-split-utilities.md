---
TITLE: Two-Adapters Policy for Runtime-Split Utilities (Rate Limit, Email HTML)
AI_CONTEXT: Documents the policy and maintenance rule for utilities that exist in two implementations because the runtimes differ (Node/Edge vs Deno). The Phase 5B-3 hardening of `apps/web/lib/security/rate-limit.ts` did not initially port to `supabase/functions/_shared/rate-limit.ts` and surfaced as architectural drift in Phase 6A. This ADR closes that loop with an explicit rule.
DEPENDENCIES:
  - apps/web/lib/security/rate-limit.ts
  - supabase/functions/_shared/rate-limit.ts
  - supabase/functions/_shared/email-html.ts
  - apps/web/lib/email/index.ts
  - agent-os/standards/global/architecture-vocabulary.md
  - agent-os/standards/global/software-fundamentals.md
  - agent-os/standards/global/platform-package-rules.md
TECH: [nextjs, supabase, monorepo]
---

# ADR-0080: Two-Adapters Policy for Runtime-Split Utilities

**Status:** Accepted
**Date:** 2026-05-05
**Deciders:** juancva (project owner), Claude (executing the walrus plan)
**Plan:** `~/.claude/plans/planea-como-mejoramos-para-luminous-walrus.md` (Phase 5B + Phase 6A)

## Context

Some utilities exist as two implementations because the runtimes differ:

| Concern | Node/Edge runtime (apps/web/lib/) | Deno runtime (supabase/functions/_shared/) |
|---------|-----------------------------------|--------------------------------------------|
| Rate limit | `apps/web/lib/security/rate-limit.ts` | `supabase/functions/_shared/rate-limit.ts` |
| Email HTML primitives | `apps/web/lib/email/` (React Email) | `supabase/functions/_shared/email-html.ts` (string templates) |

The two-adapters rule from `architecture-vocabulary.md` says: "do not introduce a port until two adapters justify it." Both pairs above satisfy the rule (web + Deno are real adapters with incompatible package boundaries — Deno cannot import npm-style apps/web modules without a Deno-compatible build path).

Phase 5B-3 hardened the Node-side rate limiter (LRU-on-write + `MAX_STORE_SIZE=10_000` + `maybeCleanup` gate) to close two CRIT findings. Phase 6A architecture review caught the omission: the Deno-side copy was not updated. The same security claims (flood-bypass resistance, memory cap) did not hold there.

## Decision

1. **Both adapters MUST keep the same caller-facing semantics**: signature, return shape, security properties. If a caller can rely on behavior X in one adapter, the other must hold X.

2. **The implementations may differ in idiom**: `npm:` imports in Deno, package imports in Node; `Deno.serve` vs `Request`; etc. That is the whole point of having two adapters.

3. **Maintenance rule (the gap Phase 6A surfaced)**: when modifying one adapter, the same change MUST be ported to the other in the same commit OR a follow-up commit must land before the current branch merges. A cross-reference comment in each file points to the sibling.

4. **Where this rule applies today**:
   - `apps/web/lib/security/rate-limit.ts` ↔ `supabase/functions/_shared/rate-limit.ts`
   - `apps/web/lib/email/index.ts` ↔ `supabase/functions/_shared/email.ts` — aligned 2026-05-07: sanitized public error messages, structured logging, timing. Channel differs by design (Node: DB tables via lib/logging; Deno: stdout via logger.ts). See `agent-os/standards/global/two-adapters-drift.md`.
   - `apps/web/lib/email/` ↔ `supabase/functions/_shared/email-html.ts` (semantics: every interpolated user-supplied value goes through escape; both runtimes preserve XSS safety)

5. **Where this rule does NOT apply**:
   - Pure types / Zod schemas: those CAN diverge (Deno cannot import from `apps/web/`); the cost of drift is bounded to the Deno fork that maintains it.
   - Single-runtime utilities (only one of the two pairs above): no other runtime, no policy needed.

## Consequences

**Positive:**
- Closes the silent drift class of bug. Phase 5B-3 introduced the LRU on the Node side; Phase 6A caught the Deno gap; ADR-0080 turns the catch into a documented rule so future drifts surface in code review or full-review-loop arch reviewer.
- Forks creating new runtime-split utilities have a clear policy: two adapters or none.
- The cross-reference comments in each file teach the next contributor the rule at the moment of editing.

**Negative / accepted:**
- One change → two commits (or a single coordinated commit). Acceptable because the alternative (silent drift) is more expensive in the long run.
- Forks that only deploy on one runtime still ship both adapters. Tree-shaking handles this in production bundles; the maintenance cost is the only real overhead.

## When to revisit

Reopen if:
- A third runtime appears (e.g., a Cloudflare Worker target). Then we either (a) extract a runtime-agnostic core and three adapters around it, or (b) drop one of the existing runtimes if the third subsumes it.
- A shared `packages/security` becomes feasible (e.g., Bun or Node-compatible Deno). At that point the two-adapter shape is a real deep module candidate.
