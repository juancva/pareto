---
name: Review Foundations Axis
description: The cross-cutting foundational axis every reviewer AND builder applies in addition to its domain: judge code as Code-as-Context for the future, Clarity Triad + 7 proxies, DRY/KISS/YAGNI/guard-clauses, staff-grade-pareto pillars, realtime-by-default. Distilled + portable; mirrored into review/build skill folders.
domain: global
tech: [global]
status: active
---

# Review Foundations Axis

The single cross-cutting set every reviewer applies IN ADDITION to its domain checks, and every builder applies AS IT WRITES. A distillation (checklist citing its SSoT files for full detail), deliberately self-sufficient so it stays correct when copied into a skill folder or forked. Mirrored into review/build skills as `references/foundations-axis.md` by `~/.claude/scripts/sync-foundations-axis.sh`; source of truth is THIS file.

## Section 0: The bar (Code-as-Context for the future)

Judge each artifact by ONE question: **"Is this clear enough to be CORRECT context for the next AI or human to UNDERSTAND, MAINTAIN, and BUILD ON TOP of?"** Not "does it pass tests", not "does it match what's already here".

- Implementation clarity must be EXCELLENT, never merely "good enough": the code IS the context an AI reads and generates by analogy, and the surface a junior dev or no-coder learns from.
- **Do NOT rubber-stamp existing code.** Conform to an existing pattern ONLY when it is genuinely good Code-as-Context. If the existing code is a poor pattern, flag it as CaC-debt and do NOT propagate it or cite it as canonical. This OVERRIDES the default reviewer reflex "pre-existing never blocks / match what's already here": pre-existing bad code may not block the current PR, but it is surfaced as CaC-debt and is never the conformity target for new code.
- Every finding cites the violated proxy/principle by name or number. "Could be clearer" is not actionable; "proxy 3 gray-box: 9 positional params" is.

## Section 1: Clarity Triad + 7 binary proxies (software-fundamentals F3)

**Complexity (the enemy):** "anything related to the STRUCTURE of a software system that makes it hard to understand AND modify" (Ousterhout). It is about structure, not line count; the test is whether the NEXT reader (junior, no-coder, AI) can understand and modify it, not whether it works today.

A deep module (simple interface over rich implementation) pays off three ways at once because they are one property: easy to change (complexity encapsulated), readable by a junior/no-coder from the interface alone, and lets an AI generate correct code by analogy. Measure by 7 binary pass/fail proxies (cite by number):
1. **Module depth** -- rich behind a simple interface; a single-caller pass-through fails the deletion test.
2. **Indirection <= 3** -- file hops to follow a flow end to end; > 3 is a signal (objective via dependency-cruiser where available).
3. **Gray-box test** -- usable from name + signature + types without reading the body.
4. **Ubiquitous language** -- names match CONTEXT.md domain terms, no mental translation.
5. **Easy-to-test = easy-to-understand** -- needs 4+ mocks / heavy setup => interface is wrong, deepen first. Two exits: internal tangle => deepen; one genuinely external collaborator (clock, network, DB, payment) => add a *test seam* (Feathers), an injection point with a production default so a test can substitute a double without editing in-place. A module testable only by reaching into internals (no seam) is a should-fix defect, not a license to write a fragile test.
6. **WHY present, WHAT absent** -- comments explain non-obvious why; names say the what.
7. **Single canonical pattern** -- exactly one correct way per concern (response envelope, entity-hook SSoT, backend-layer); two ways = doubt.

Four design-time Ousterhout principles reinforce the proxies: **define errors out of existence** (design the interface so the bad state cannot occur, beats throwing and forcing every caller to catch); **pull complexity downward** (the module absorbs unavoidable complexity once, so callers do not deal with it forever); **information hiding** (hide a design decision behind the interface; the same knowledge appearing in 2+ modules is LEAKAGE, a should-fix); **general-purpose modules are deeper** (a slightly general interface that is also simpler beats one hard-shaped to today's single caller, but YAGNI still governs). Full APoSD principle map + the deliberate comments-first divergence: software-fundamentals F3.

## Section 2: Dev principles (dev-principles.md), priority KISS > YAGNI > DRY

- **KISS** -- boring over clever; a clear 50-line function beats a clever 30-line one.
- **YAGNI** -- no abstractions for hypothetical futures; three similar lines beat a premature abstraction.
- **DRY** -- extract at 3 occurrences (flag at 2 only with measurable cost); SSoT for constants/configs/types. DRY is about knowledge duplication, not text.
- **Composition over inheritance** -- hooks/mixins/function composition; no class hierarchies 3+ deep.
- **Guard clauses & fail-fast** -- validate at the top, exit early, throw at the boundary; no nested if-pyramids.
- **Measurable cost rule** -- flag a violation only when you can name the measurable cost (severity: critical / should-fix / nice-to-have); makes "is this confusing?" objective via the proxies above.

## Section 3: Staff-grade Pareto (4 pillars + junior test)

Every change passes all four: **Performance** (cache by default, no extra round-trips, loading states), **Security** (server-side validation, RLS INSERT/UPDATE parity, never trust the frontend, least privilege), **Modularity** (SSoT for constants/types, RPC-first, deps inward, deep modules), **Scalability** (query patterns that survive 1M+ rows, paginated lists, stateless functions). Never enterprise (no ceremony), never junior-*quality* (no slop) -- but ALWAYS junior-*comprehensible* (the junior test: a junior dev or no-coder understands the interface without the implementation). Staff-grade = senior-quality AND newcomer-readable at once.

## Section 4: Realtime-by-default (mandatory for the user's stack)

Every UI with mutable data uses Supabase Realtime. Skipping requires an authorization comment `// realtime: skipped: {reason}: authorized by {name} on {date}`. (Supabase-app-scoped: for a non-Supabase fork, this section is N/A; the reviewer notes the realtime equivalent or skips.)

**RSC boundary (coverage must not stop at the hook layer):** mutable data never travels as a static RSC prop into a client component. Server-fetched mutable entities use ONE of the two named primitives: **Live Query** (default: client component reads the canonical hook; RSC seeds the cache via the queryOptions factory + HydrationBoundary) or **Live Refresh** (RSC-pure/anon surfaces only: a `RealtimeRefreshListener` triggers a debounced `router.refresh()`; the mutating action uses `updateTag`, not SWR `revalidateTag`). Never both for the same UI. Reviewer check: "does this diff pass entity fields from an RSC fetch into a client component as frozen props?" SSoT: `supabase/realtime-by-default` (RSC boundary section); terms in root `CONTEXT.md`.

## Section 5: Outhouse Principle (resilience / single-point-of-failure, conditional)

Resilience companion to KISS (distinct from Ousterhout's complexity lens above; do not confuse the two). Decouple critical functions so a single failure is swappable, not catastrophic ("swap the bucket", not "the whole toilet breaks"). **Apply ONLY when a failure would be catastrophic**, never everywhere (decoupling has a cost; YAGNI still governs). Reviewer check: "does this change introduce a single point of failure where a critical write is hard-wired to a fragile dependency?" Example: payment capture and the receipt email must be separate steps (email down must not roll back the charge). For pure UI, the equivalent is graceful degradation (a failing analytics call must not block checkout). Full detail + analogy: `agent-os/standards/global/outhouse-principle.md`.

## How to apply

- Reviewers: run these checks IN ADDITION to your domain checks; cite the violated proxy/principle. Tier 1 = no-behavior-change fix; Tier 2 = shallow->deep refactor with a trade-off; Tier 3 = interface/architecture change (hand off to `/improve-codebase-architecture`, grill required).
- Builders: apply AS YOU WRITE. The code you produce must be excellent Code-as-Context for the future, not just pass tests.
- Planners: every phase/task must be planned to satisfy this axis (`shape-spec` bakes it into `standards:`; `plan-review-loop` rejects plans whose code shape would be poor CaC).

## Sources (cite for full detail; this axis is the portable distillation)

- `agent-os/standards/global/software-fundamentals.md` (F1-F6 + Clarity Triad + 7 proxies)
- `agent-os/standards/global/dev-principles.md` (DRY/KISS/YAGNI/composition/guard-clauses/measurable-cost)
- `agent-os/standards/global/staff-grade-pareto.md` (4 pillars; project-scope, essence inlined above for portability)
- `~/.claude/rules/realtime-by-default.md` + `supabase/realtime-by-default` standard
- `agent-os/standards/global/outhouse-principle.md` (resilience / SPOF lens, Section 5; conditional)
- ADR-0114 (Clarity Triad lens). Drift guard: `~/.claude/rules/foundations-axis-drift.md`.
