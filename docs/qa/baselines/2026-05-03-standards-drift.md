---
title: Standards Drift Analysis — Phase 1B Architecture Research
date: 2026-05-03
author: researcher (AI)
status: draft
phase: 1B — read-only research
---

# Standards Drift Analysis: 2026-05-03

## Executive Summary

| Domain | Gaps | Drifts | Wins | Severity |
|--------|------|--------|------|----------|
| Pocock Skills (local equivalents) | 2 | 1 | 6 | LOW |
| Ousterhout / Software Fundamentals | 1 | 0 | 5 | LOW |
| Next.js 16 App Router | 2 | 2 | 3 | MEDIUM |
| Supabase RLS Testing | 3 | 1 | 2 | HIGH |
| **Total** | **8** | **4** | **16** | |

Priority breakdown: 1 critical drift (RLS testing coverage), 3 should-fix gaps, 8 no-action wins.

---

## Domain 1: Pocock Skills

### External Sources Read

- `improve-codebase-architecture/SKILL.md` and `LANGUAGE.md` (raw GitHub)
- `tdd/SKILL.md`, `zoom-out/SKILL.md`, `diagnose/SKILL.md`, `triage/SKILL.md`
- `to-prd/SKILL.md`, `to-issues/SKILL.md`, `grill-with-docs/SKILL.md`

### What Each Pocock Skill Does

| Skill | Core function | Key vocabulary |
|-------|--------------|----------------|
| `improve-codebase-architecture` | Explore codebase for shallow modules, apply deletion test, grilling loop to propose deepening. Side effects: update CONTEXT.md + offer ADRs inline. | deletion test, depth, seam, adapter, leverage, locality |
| `tdd` | Vertical-slice Red-Green-Refactor. One test at a time. Never horizontal (per layer). Tests verify behavior through interface, not internals. | tracer bullet, vertical slice, interface = test surface |
| `zoom-out` | Prompt injection (disable-model-invocation): "give me a map of all relevant modules using domain glossary vocabulary." One-liner. | domain glossary, module map |
| `diagnose` | 6-phase hard-bug discipline: feedback loop first (most important), reproduce, hypothesize ranked, instrument (1 var at a time), fix + regression test (only if correct seam), cleanup. | feedback loop, seam, HITL bash script |
| `triage` | Issue tracker state machine: 5 states (needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix). AGENT-BRIEF for ready-for-agent. .out-of-scope/ for rejected enhancements. | HITL, AFK, AGENT-BRIEF |
| `to-prd` | Post-grill: synthesize conversation into PRD on issue tracker. PRD sections: problem, solution, user stories, implementation decisions, testing decisions, scope boundaries. Module design = deep modules first. | deep module, vertical slice |
| `to-issues` | Break PRD into vertical-slice tracer-bullet issues. HITL vs AFK classification. Dependency ordering, acceptance criteria. | tracer bullet, HITL/AFK, vertical slice |
| `grill-with-docs` | Stress-test a plan against domain model, sharpen terminology, update CONTEXT.md inline. ADR only when: hard-to-reverse + surprising + genuine trade-offs (all 3). | ubiquitous language, CONTEXT.md, ADR filter |

### Comparison with Local Skills

| Pocock Skill | Local Equivalent | Status | Gap/Win |
|--------------|-----------------|--------|---------|
| `improve-codebase-architecture` | `~/.claude/skills/improve-codebase-architecture/` | **WIN** | Local skill closely mirrors Pocock's. We have `software-fundamentals.md` + `architecture-vocabulary.md` + the skill itself. Pocock's LANGUAGE.md is essentially our `architecture-vocabulary.md`. Minor diff: Pocock's mentions "Design It Twice" in INTERFACE-DESIGN.md companion (we don't have that file). |
| `tdd` | `~/.claude/skills/tdd/` | **WIN** | Local skill exists, vertical-slice principle documented in `software-fundamentals.md` §4. |
| `zoom-out` | `~/.claude/skills/zoom-out/` | **WIN** | Local skill exists (disable-model-invocation). |
| `diagnose` | `~/.claude/skills/debug/` (via `/debug` command) | **PARTIAL GAP** | `diagnose` has a rigorous 6-phase protocol (feedback loop first, tag debug logs with [DEBUG-prefix], cleanup checklist). Local `/debug` delegates to `debugger` agent (opus) but lacks the explicit 6-phase checklist. Specifically missing: (1) debug log tagging pattern [DEBUG-xxxx], (2) the "feedback loop first, refuse to hypothesize without one" rule, (3) HITL bash script pattern for GUI-only bugs. Action: UPDATE `debugger` agent or create companion `/diagnose` rule with the 6-phase protocol. |
| `triage` | `~/.claude/skills/triage/` | **WIN** | Local triage skill exists. Pocock's adds: AGENT-BRIEF format, `.out-of-scope/` knowledge base pattern. The `.out-of-scope/` pattern is not in our triage skill or any standard. Minor gap. |
| `to-prd` | `~/.claude/skills/to-prd/` | **WIN** | Local skill exists (Pocock batch, 2026-05-02 per MEMORY.md). |
| `to-issues` | `~/.claude/skills/to-issues/` | **WIN** | Local skill exists (Pocock batch). |
| `grill-with-docs` | `~/.claude/skills/grill-me/` (with `--with-docs` flag) | **WIN** | Local `/grill-me --with-docs` is the equivalent. Pocock's ADR filter rule (all 3: hard-to-reverse + surprising + genuine trade-offs) is stated in `grill-with-docs/SKILL.md` — check if this 3-condition gate is in our local `/grill-me`. |
| `setup-matt-pocock-skills` | N/A | **SKIP** | Setup skill for issue tracker config. We use Linear directly. Not needed. |

### Pocock Vocabulary Gaps

Terms Pocock uses in `improve-codebase-architecture/LANGUAGE.md` not yet covered in our standards:

| Term | Pocock definition | Our coverage |
|------|------------------|--------------|
| `module` | Anything with interface + implementation. Scale-agnostic. | COVERED: `architecture-vocabulary.md` verbatim |
| `interface` | Everything caller must know (type sig + invariants + error modes + ordering + config + perf). | COVERED: `architecture-vocabulary.md` |
| `depth` | Leverage at the interface. Deep = big behavior behind small interface. | COVERED |
| `seam` | Where interface lives; alter behavior without editing in-place. | COVERED |
| `adapter` | Concrete thing satisfying interface at seam. Describes role, not substance. | COVERED |
| `leverage` | What callers get from depth. | COVERED |
| `locality` | What maintainers get from depth. | COVERED |
| `deletion test` | Imagine deleting module. Complexity disappears = pass-through. Reappears in N callers = earning its keep. | COVERED: `software-fundamentals.md` §3 and `architecture-vocabulary.md` |
| `internal seam` | Private seam within module implementation (vs external seam at interface). | **GAP**: `architecture-vocabulary.md` does not distinguish internal vs external seams. Pocock's LANGUAGE.md: "A deep module can have internal seams (private to its implementation, used by its own tests) as well as the external seam at its interface." This is a nuanced addition. |
| `tracer bullet` | Thin vertical slice through ALL layers. One slice per issue. | COVERED: `to-issues` and `software-fundamentals.md` §5 mention vertical slices. But `tracer bullet` as a named term is not in `architecture-vocabulary.md`. |
| `HITL / AFK` | HITL = requires human interaction. AFK = agent can implement without human. | NOT IN STANDARDS: only in `triage` skill. Useful distinction for issue grooming. Worth adding to planning vocabulary. |

---

## Domain 2: Ousterhout "A Philosophy of Software Design"

### External Source

LLM synthesis (Ousterhout's principles are well-known to LLMs from pre-training). Key principles:

1. Complexity is the root of all software problems. Two causes: dependencies and obscurity.
2. Strategic vs tactical programming. Tactical (make it work) accumulates complexity.
3. Deep modules: Unix `read()`/`write()` is the canonical example (5 params, enormous behavior).
4. Information hiding: best modules hide more than just data — they hide design decisions.
5. Define errors out of existence: redesign interfaces so most errors simply cannot occur.
6. Comments explain WHY, not WHAT (what is in the code already).
7. Consistency: same operation always written same way.
8. Design it Twice: design 2+ different interfaces for the same module, pick the better one.

### Comparison with `software-fundamentals.md` and `architecture-vocabulary.md`

| Ousterhout Principle | Our Coverage | Status |
|---------------------|-------------|--------|
| Deep modules | §3 of `software-fundamentals.md`, full vocabulary in `architecture-vocabulary.md` | WIN |
| Interface is the test surface | §4 of `software-fundamentals.md` | WIN |
| Information hiding (hide design decisions, not just data) | Partially in `architecture-vocabulary.md` via "implementation" definition. Not explicit that modules should hide design decisions. | PARTIAL GAP |
| Define errors out of existence (redesign interface so errors can't occur) | Not in standards. Mentioned implicitly via guard clauses in `code-quality`. | GAP — low priority (covers advanced interface design) |
| Design it Twice | Referenced in `improve-codebase-architecture` skill (INTERFACE-DESIGN.md companion). NOT in standards. | GAP — medium priority. We should add 1-line to `software-fundamentals.md` §3 and/or `architecture-vocabulary.md` |
| Comments explain WHY not WHAT | In `code-quality` standard and `software-fundamentals.md` §6 (AI verbosity = defect). | WIN |
| Consistency | In `naming-conventions`, `code-quality` | WIN |
| Tactical vs strategic programming | Not explicitly in standards but implied by "Staff-grade Pareto" + "No weak solutions". | WIN (different framing, same intent) |

### Recommendation

UPDATE `architecture-vocabulary.md` to add:
- "internal seam" distinction (also serves Pocock vocabulary gap above)
- one-line mention of "Design It Twice" under the depth/interface section

Both fit within the existing document and require no new standard.

---

## Domain 3: Next.js 16 App Router

### External Sources Read

- Official Next.js 16.2.4 docs: `server-and-client-components` page
- Official Next.js 16.2.4 docs: `use cache` directive reference
- WebSearch: `use cache` vs `unstable_cache` migration guidance

### Key 2026 Findings

**`'use cache'` is now stable in Next.js 16.0.0** (enabled via `cacheComponents: true` in `next.config.ts`). The `unstable_cache` API is still available but the official recommendation is to migrate to `'use cache'`. Key behavioral differences:

1. `'use cache'` operates at function/component/file level (compiler-integrated, automatic key generation)
2. `cookies()` / `headers()` inside `'use cache'` scope = guaranteed runtime crash (must read outside and pass as arg)
3. `React.cache()` is isolated inside `'use cache'` boundaries (cannot share values across the boundary)
4. Default profile: stale 5min client, revalidate 15min server. On-demand via `cacheTag`/`revalidateTag`.
5. `'use cache: remote'` for persistent cross-serverless-instance cache (network roundtrip + platform fees)
6. `'use cache: private'` for compliance use cases where cookies/headers must be read inside

**`server-only` / `client-only` packages**: Next.js 16 handles these internally, providing clearer build-time errors. Explicitly importing `server-only` is optional but recommended as guard.

**RSC composition pattern (new explicit guidance)**: Server Components can be passed as props to Client Components via `children` slots. This is the canonical way to "compose server-rendered UI within client components" — avoids "use client" spreading upward.

### Comparison with Existing Standards

| Concept | External 2026 Guidance | Local Standard | Status | Action |
|---------|----------------------|----------------|--------|--------|
| Server vs Client boundary | Children/slots pattern for RSC inside Client Components. `"use client"` spreads downward. `server-only` package for build-time enforcement. | `nextjs-app-router-conventions.md` covers "push use client down" and slot pattern | WIN | No action |
| `'use cache'` directive | Stable in Next.js 16. Replaces `unstable_cache`. `cookies()` banned inside scope. `cacheLife()`/`cacheTag()` for lifecycle. | `.claude/rules/no-cookies-in-cache-scope.md` covers the `cookies()` crash. No standard covers `'use cache'` migration or usage patterns. | **GAP** | CREATE `standards/global/nextjs-use-cache-patterns.md` OR UPDATE `nextjs-app-router-conventions.md` to add `'use cache'` section |
| `unstable_cache` status | Officially deprecated in favor of `'use cache'`. Should migrate. | No standard documents this transition. `no-cookies-in-cache-scope.md` rule references `unstable_cache` as the problem source. | **DRIFT** | UPDATE `nextjs-app-router-conventions.md`: note `unstable_cache` is deprecated, prefer `'use cache'` with `cacheComponents: true`. |
| proxy.ts vs middleware.ts | No official Next.js guidance for `proxy.ts` (this is a Supabase pattern on top of Next.js). Next.js uses `middleware.ts` per docs. | `session-proxy-pattern.md` is excellent and accurate. `nextjs-app-router-conventions.md` line 102 still says "Middleware for auth" (should say "proxy.ts for auth"). | **DRIFT** | UPDATE `nextjs-app-router-conventions.md` line 102: change "Middleware for auth" to "proxy.ts for auth (not middleware.ts — see supabase/session-proxy-pattern)". |
| Route handlers vs server actions | Official: Route Handlers for webhooks, streaming, public APIs. Server Actions for form mutations. Explicit warning: Server Actions are RSC-bound, cannot call from non-React contexts. | `backend-layer-selection.md` has the best-in-class decision matrix. Covers 2-year test. | WIN | No action |
| Error boundaries | `error.tsx` requires `"use client"`. Nested error boundaries per route segment. | `error-boundary-strategy.md` covers 3 levels. `nextjs-not-found-route-groups.md` covers the catch-all pattern. | WIN | No action |
| `server-only` package usage | Now optional (Next.js 16 handles internally) but recommended as explicit guard. | No standard mentions `server-only` / `client-only` packages. | **GAP** | UPDATE `nextjs-app-router-conventions.md`: add 1-paragraph on `server-only` / `client-only` as optional but recommended build-time guards for lib files. |

---

## Domain 4: Supabase RLS Testing

### External Sources Read

- `supabase.com/docs/guides/auth/row-level-security` (official)
- `supabase.com/docs/guides/database/postgres/row-level-security` (official)
- `supabase.com/docs/guides/local-development/testing/pgtap-extended` (official)
- WebSearch: pgTAP RLS role-switching patterns 2025

### Key 2026 Findings

**pgTAP is the official Supabase-recommended tool for RLS integration testing.** The test helpers (`supabase-test-helpers` by usebasejump, integrated via dbdev) provide:

1. `tests.create_supabase_user(email)` — creates test user with real auth.users row
2. `tests.authenticate_as(email)` — switches JWT context, subsequent queries run as that user
3. `tests.get_supabase_uid(email)` — retrieve user UUID
4. `tests.clear_authentication()` — reset to anon

**INSERT/UPDATE parity testing pattern (pgTAP)**:
- INSERT blocks throw `42501` (permission denied) — testable with `throws_ok()`
- UPDATE/DELETE blocks do NOT throw — they silently affect 0 rows — testable only via `lives_ok()` + manual check of affected count

**Role-switching test structure**:
```sql
-- Switch roles, assert access, switch back, assert denial
select tests.authenticate_as('org_owner');
select lives_ok($$ update orgs set name = 'test' where id = org_id $$, 'owner can update');
select tests.authenticate_as('org_editor');
select throws_ok($$ delete from orgs where id = org_id $$, '42501', 'editor cannot delete');
```

**Pre-test hook pattern**: `000-setup-tests-hooks.sql` runs first (alphabetical). Centralizes user creation and extension install.

**Security Definer helpers**: RLS helper functions (e.g., `is_account_member()`) must be `SECURITY DEFINER` to avoid recursive RLS triggers.

### Comparison with Existing Standards

| Concept | External 2026 Guidance | Local Standard | Status | Action |
|---------|----------------------|----------------|--------|--------|
| RLS testing with real DB (not mocks) | pgTAP + supabase-test-helpers. Real DB, role-switching via `authenticate_as()`. | `testing-strategy.md` §RLS: "use real Supabase test project, ANON_KEY for assertions, SERVICE_ROLE only for setup/teardown." Principle is right but NO pgTAP pattern. | **GAP (critical)** | UPDATE `testing-strategy.md` §RLS: add pgTAP role-switching pattern, `authenticate_as()`, INSERT throws / UPDATE silent-fail differentiation. |
| INSERT throws 42501, UPDATE silent 0 rows | Standard behavior. Different assertion pattern per operation. | `rls-silent-failures.md` covers UPDATE/DELETE silent failure for client SDK calls. Does NOT cover the pgTAP testing pattern (`throws_ok` vs `lives_ok` + count check). | **GAP** | UPDATE `rls-silent-failures.md` to add §Testing: explain how to test silent failures with pgTAP (`lives_ok` + count assertion vs `throws_ok` for INSERT). |
| INSERT/UPDATE parity (same conditions in both) | Explicit pgTAP test for each: test that INSERT validates AND that UPDATE validates same conditions. | `rls-pragmatic.md` documents the security exploit class well. Does NOT tell engineers HOW to test for parity (no test code example). | **GAP** | UPDATE `rls-pragmatic.md` §INSERT/UPDATE Parity: add pgTAP test example that verifies parity (test INSERT with condition, test UPDATE bypasses same condition). |
| `security definer` RLS helper functions | Must be `SECURITY DEFINER` to avoid recursive RLS in helpers. Already in `rls-pragmatic.md`. | `rls-pragmatic.md` §Helper Functions. | WIN | No action |
| Performance: `(SELECT auth.uid())` wrapper | Same as our standard. | `rls-pragmatic.md` §Performance Rules. | WIN | No action |

---

## Pocock Skills Inventory: Adopt / Merge / Skip

| Pocock Skill | Recommendation | Rationale |
|---|---|---|
| `improve-codebase-architecture` | **SKIP import** (already have equivalent) | Our local skill mirrors Pocock's. Vocabulary is in `architecture-vocabulary.md`. Minor gap: add `internal seam` distinction to vocab. |
| `tdd` | **SKIP import** (already have equivalent) | Local skill + `software-fundamentals.md` §4 covers it. |
| `zoom-out` | **SKIP import** (already have equivalent) | Identical SKILL.md structure (disable-model-invocation). |
| `diagnose` | **MERGE** into `debugger` agent or create `/diagnose` companion rule | Pocock's 6-phase protocol adds: debug log tagging [DEBUG-prefix], "feedback loop first" as hard gate, HITL bash script fallback. These are operationally valuable additions. |
| `triage` | **MERGE** `.out-of-scope/` pattern into triage skill | Local triage skill exists. Pocock adds the `.out-of-scope/` knowledge base (rejected enhancements accumulate, not just closed). |
| `to-prd` | **SKIP** (already imported in Pocock batch 2026-05-02) | |
| `to-issues` | **SKIP** (already imported in Pocock batch 2026-05-02) | |
| `grill-with-docs` | **SKIP** (equivalent is `/grill-me --with-docs`) | Verify local skill has the 3-condition ADR gate (hard-to-reverse + surprising + genuine trade-offs). |
| `setup-matt-pocock-skills` | **SKIP** | Linear-specific setup. We have pm-sync rule + Linear MCP config. |

---

## Top 5 Actionable Recommendations for Phase 2

Priority ordered by: impact × ease of update (Pareto 20% driving 80% of standards quality).

### P1 (Critical): UPDATE `testing-strategy.md` — Add pgTAP RLS Test Patterns

**What**: Add §"RLS Integration Testing (pgTAP)" with: `authenticate_as()` pattern, `tests.create_supabase_user()`, INSERT `throws_ok()` vs UPDATE `lives_ok()` + count check, pre-test hook naming convention, link to supabase-test-helpers.

**Why critical**: Current standard says "use real test project" but gives no pgTAP patterns. Engineers writing RLS tests today have no operational guidance beyond "don't use service_role for assertions." This is the most concrete missing operational guidance in the entire standards corpus.

**Where**: UPDATE `agent-os/standards/global/testing-strategy.md` §RLS testing, and cross-link from `rls-pragmatic.md` and `rls-silent-failures.md`.

### P2 (Should-fix): UPDATE `nextjs-app-router-conventions.md` — Three additions

**What**: (a) Change line 102 "Middleware for auth" to "proxy.ts for auth (see supabase/session-proxy-pattern)", (b) Add `'use cache'` vs `unstable_cache` migration note (stable in Next.js 16, `cacheComponents: true`), (c) Add `server-only` / `client-only` package recommendation.

**Why**: The middleware drift is a correctness issue — new engineers reading the standard will implement middleware when they should use proxy.ts. The `use cache` gap means engineers writing cached data functions have no standard to follow and may keep using `unstable_cache` indefinitely.

**Where**: UPDATE `agent-os/standards/global/nextjs-app-router-conventions.md`.

### P3 (Should-fix): UPDATE `rls-pragmatic.md` + `rls-silent-failures.md` — Add pgTAP test examples

**What**: Add a §Testing to `rls-pragmatic.md` showing a complete pgTAP test for INSERT/UPDATE parity. Update `rls-silent-failures.md` to add pgTAP-specific testing section alongside the existing client SDK pattern.

**Why**: These two standards document the security properties but leave the testing gap. The pgTAP patterns are the integration test layer that enforces these properties are actually working.

**Where**: UPDATE `agent-os/standards/supabase/rls-pragmatic.md` and `agent-os/standards/supabase/rls-silent-failures.md`.

### P4 (Nice-to-have): UPDATE `architecture-vocabulary.md` — Add internal seam + Design It Twice + tracer bullet

**What**: (a) Add "internal seam" as a sub-concept of seam (seam private to module implementation, used by module's own tests, vs external seam at interface), (b) add one-line mention of "Design It Twice" as a deepening tool, (c) add "tracer bullet" as an alias for vertical slice.

**Why**: Closes the Pocock vocabulary gap. "Internal seam" is a genuinely new concept that helps engineers understand why module internals can still be testable without leaking the seam to callers. "Design It Twice" is referenced in the `improve-codebase-architecture` skill companion file but not in the shared vocabulary.

**Where**: UPDATE `agent-os/standards/global/architecture-vocabulary.md`.

### P5 (Nice-to-have): MERGE `diagnose` 6-phase protocol into debugger workflow

**What**: Add to `debugger` agent prompt or create `~/.claude/rules/diagnose-protocol.md`: (a) "feedback loop first" as a hard gate (refuse to hypothesize without one), (b) debug log tagging with `[DEBUG-xxxx]` prefix (easy cleanup at end), (c) HITL bash script fallback for GUI-only bugs.

**Why**: These three additions from Pocock's `diagnose` skill are operationally high-value debugging hygiene that we don't currently enforce. The [DEBUG-tag] pattern alone eliminates "stale debug log" incidents.

**Where**: UPDATE `~/.claude/agents/debugger.md` or CREATE `~/.claude/rules/diagnose-protocol.md`.

---

## Vocabulary Diff: Pocock Terms vs Our Standards

| Term | Pocock Source | Our `architecture-vocabulary.md` | Our `software-fundamentals.md` | Status |
|------|--------------|----------------------------------|-------------------------------|--------|
| `module` | LANGUAGE.md | Defined | Referenced | COVERED |
| `interface` | LANGUAGE.md | Defined | Referenced | COVERED |
| `implementation` | LANGUAGE.md | Defined | Referenced | COVERED |
| `depth` | LANGUAGE.md | Defined | Referenced | COVERED |
| `seam` | LANGUAGE.md (from Feathers) | Defined | Referenced | COVERED |
| `adapter` | LANGUAGE.md | Defined | Referenced | COVERED |
| `leverage` | LANGUAGE.md | Defined | Referenced | COVERED |
| `locality` | LANGUAGE.md | Defined | Referenced | COVERED |
| `deletion test` | LANGUAGE.md + improve-codebase-architecture | In vocabulary + fundamentals §3 | In §3 | COVERED |
| `internal seam` | LANGUAGE.md (nuanced distinction) | NOT PRESENT | NOT PRESENT | **GAP** |
| `tracer bullet` | to-issues, TDD skill | NOT IN VOCABULARY (mentioned in skills) | Mentioned as "vertical slice" | PARTIAL |
| `Design It Twice` | INTERFACE-DESIGN.md companion | NOT IN VOCABULARY | NOT IN FUNDAMENTALS | **GAP** |
| `HITL / AFK` | triage, to-issues | NOT IN ANY STANDARD | NOT IN FUNDAMENTALS | GAP (low priority) |
| `AI verbosity is a defect` | TDD skill / Pocock talk | In `software-fundamentals.md` §6 | §6 | COVERED |
| `small deliberate steps` | Thomas/Hunt via Pocock | `software-fundamentals.md` §5 | §5 | COVERED |

### Confirmation: Our Standards Are AHEAD on These Concepts

Items where Blueprint's standards exceed or match Pocock's explicit documentation:

1. **RLS INSERT/UPDATE parity** — `rls-pragmatic.md` has the full exploit class documented. Pocock doesn't have an equivalent standard (though `to-prd` mentions deep modules, not RLS specifics).
2. **Backend layer hierarchy** — `backend-layer-selection.md` is more complete than anything in the Pocock skills set.
3. **Ubiquitous language (CONTEXT.md)** — We have a formal `context-md-format.md` standard. Pocock has CONTEXT-FORMAT.md as a companion file but it's weaker (one-sentence definitions, no mandatory format).
4. **AI loop safety patterns** — 9 patterns documented in `ai-loop-safety-patterns.md`. No Pocock equivalent.
5. **Realtime by default** — Project-specific but a uniquely strong operational standard.
6. **`'use cache'` cookie scope crash prevention** — `.claude/rules/no-cookies-in-cache-scope.md` is ahead of any documented standard in the Next.js ecosystem (it's based on a real incident).

---

## Notes for Phase 2 Executor

- All recommendations are UPDATE-first (anti-fragmentation). Only the `'use cache'` patterns might warrant a new standard file, but UPDATE to `nextjs-app-router-conventions.md` is preferred if it doesn't overload the file.
- The `nextjs-app-router-conventions.md` drift (line 102 "Middleware for auth") is the only finding that is technically incorrect — not just a gap. Fix first.
- The pgTAP RLS testing gap is the highest-value addition: it bridges a security property (RLS correctness) with an operational testing practice. Engineers currently have no way to know HOW to test their RLS policies from within the standards corpus.
- `architecture-vocabulary.md` is high-quality. The internal seam distinction is additive (1-2 sentences), not corrective.
