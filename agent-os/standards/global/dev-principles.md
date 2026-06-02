---
name: Dev Principles
description: Classic development principles. DRY, KISS, YAGNI, composition over inheritance, guard clauses, fail-fast. Sit at the same level as software-fundamentals. Reviewers and builders enforce both axes.
domain: global
tech: [global]
status: active
---

# Dev Principles

Classic development principles that ALL builders and reviewers MUST respect at write time and review time. They are universal: web, mobile, Xano, n8n, Flutter, Bubble (with adaptations, see "Platform adaptations" below).

Sister standard: `software-fundamentals.md`. These two are complementary, not overlapping. See "No-overlap table" below.

## Why these and not others

The principles below are the ones that empirically show up in this codebase's review findings, in CLAUDE.md user-level guidance, and in cross-project rules. Every principle here resolves a class of AI-era failures (copy-paste explosion, premature abstraction, deep nesting, silent failures). New principles are added only when a failure pattern repeats 3+ times and is not covered by the existing six or by `software-fundamentals.md`.

## 1. KISS (Keep It Simple, Stupid)

**Priority: KISS > YAGNI > DRY.** When in tension, prefer simple.

- Prefer the boring solution over the clever one.
- A 50-line function with no abstractions beats a 30-line function with 4 helper closures.
- Reach for a library only when the problem is in the library's sweet spot.

**Anti-patterns to flag:**
- Generic abstractions with 1 caller.
- Configuration knobs nobody asked for.
- "Future-proof" indirection (factory of factories).
- Custom DSL where a switch statement works.

## 2. YAGNI (You Aren't Gonna Need It)

Don't build for hypothetical future requirements. Three similar lines is better than a premature abstraction.

- No feature flags or backwards-compat shims when you can just change the code.
- No fallbacks for scenarios that can't happen in this codebase.
- No error handling for boundaries that don't exist (trust framework/internal guarantees, validate only at user input / external APIs).

**Anti-patterns to flag:**
- Unused config parameters "for later".
- Abstract base classes with one concrete subclass.
- "Just in case" null checks on values that are typed non-null.
- Half-finished implementations (functions that exit early because "TODO: handle X").

## 3. DRY (Don't Repeat Yourself)

Extract at 3 occurrences. Flag at 2. Two similar blocks is signal; three is a duplicate.

- Constants, configs, types: SSoT always.
- Business logic duplicated across files: extract.
- Cross-cutting concerns (auth, logging, validation): centralize.

**Anti-patterns to flag:**
- Same query string repeated in 3+ files.
- Magic numbers duplicated.
- Validation rules redefined in form schema, RPC, and middleware.
- Component prop interfaces re-typed instead of shared.

**Caveat (don't over-DRY):** two blocks that look the same but model different concepts (e.g., `User.email` validation vs `Newsletter.email` validation) should stay separate. DRY is about knowledge duplication, not text duplication.

## 4. Composition over inheritance

Compose small functions and small objects. Avoid deep inheritance chains. (Applies primarily to OOP languages: TS, Dart, Python, Java. Less relevant in functional or no-code.)

- Prefer mixins, hooks, or function composition over base classes.
- A React component that extends another React component is a smell.
- A Flutter widget tree that nests 6+ inheritors is shallow modules in disguise.

**Anti-patterns to flag:**
- Class hierarchies 3+ deep.
- Inheritance used for code reuse (instead of `is-a` modeling).
- "AbstractBase{Domain}{Action}" classes.

## 5. Guard clauses & fail-fast

Validate at the top. Exit early on invalid input. Trust the rest of the function with valid state.

- No nested `if` pyramids. Flatten via guard clauses.
- Throw at the boundary, not 10 frames deep.
- Server-side validation is non-negotiable; never trust the frontend.

**Anti-patterns to flag:**
- Functions with 4+ levels of `if` nesting.
- Errors swallowed by `try/catch` without rethrow or log.
- Validation deferred until a downstream consumer.
- "Trust the frontend" patterns (RLS gaps, missing server checks).

## 6. Measurable cost rule (anti-spam)

**Before flagging any violation, the reviewer MUST be able to articulate the measurable cost.** This is the anti-spam guardrail that keeps the axis from flooding reviews with noise.

| Severity | When to flag |
|---|---|
| `critical` | Violation creates a bug, security gap, data corruption, or measurable performance regression. |
| `should-fix` | Violation causes >30 min of future rework, ambiguity in 2+ files, or recurrent confusion (make "confusion" objective via the Clarity Triad proxies in `software-fundamentals.md` F3, not a fuzzy "is it clear?" judgment). |
| `nice-to-have` | Violation is purely aesthetic. Bundle with other nits. Do NOT spam a separate finding. |

**Examples of what NOT to flag:**
- 2 lines duplicated in the same file (extract at 3, flag at 2 means flag only when both occurrences will grow).
- A "long" function that is linear and clear (length is not complexity).
- "Could be more functional" preferences without a measurable cost.

## No-overlap table (this standard vs `software-fundamentals.md`)

| Concept | This standard | `software-fundamentals.md` |
|---|---|---|
| Avoid clever code | KISS (§1) | Fundamental 6 (AI verbosity is defect, voice-level) |
| Avoid abstraction with 1 caller | KISS, YAGNI | Fundamental 3 (shallow module if pass-through) |
| Extract at 3 | DRY (§3) | n/a |
| Shallow wrapper modules | n/a | Fundamental 3 (primary) |
| Terminology consistency | n/a | Fundamental 2 (ubiquitous language) |
| Shared design before coding | n/a | Fundamental 1 |
| Code a newcomer or AI cannot follow | recurrent confusion (soft) | Clarity Triad (F3): 7 binary proxies (objective) |
| Interface = test surface | n/a | Fundamental 4 |
| Small steps, atomic phases | n/a | Fundamental 5 |
| Composition>inheritance | §4 | n/a |
| Guard clauses, fail-fast | §5 | n/a |

**Tie-breaker:** if a finding could be flagged under either standard, prefer the one with the more specific anti-pattern entry. Don't double-flag.

## Platform adaptations

| Principle | Web (TS/React) | Xano | n8n | Bubble | Flutter/RN |
|---|---|---|---|---|---|
| KISS | apply | apply | apply | apply | apply |
| YAGNI | apply | apply | apply | apply | apply |
| DRY | apply | apply (RPCs, functions) | partial (subworkflows) | partial (reusables) | apply |
| Composition>inheritance | apply | n/a (no OOP) | n/a | n/a | apply |
| Guard clauses / fail-fast | apply | apply (precondition steps) | partial (error branches) | partial (only/when conditions) | apply |
| Measurable cost rule | apply | apply | apply | apply | apply |

**Vocab adaptation per platform:**
- Xano: "function" ≈ module, "endpoint" ≈ interface.
- n8n: "subworkflow" ≈ module, "webhook trigger" ≈ interface.
- Bubble: "reusable element" ≈ component, "API workflow" ≈ endpoint.
- Flutter/RN: "widget" / "component" ≈ module, "props" ≈ interface.

## How reviewers and loops apply this

| Artifact | Check axis |
|---|---|
| `code-reviewer` | All 5 + measurable cost rule. Primary: DRY, KISS, guard clauses. |
| `architecture-reviewer` | §1 KISS + §4 composition. Cross-ref Fundamental 3. |
| `frontend-reviewer` | §1 KISS (component complexity), §3 DRY (duplicated components), §4 composition. |
| `db-reviewer` | §2 YAGNI (unused indexes, premature partitioning), §3 DRY (duplicated RPCs). |
| `xano-code-reviewer`, `xano-architecture-reviewer` | All except §4 composition. Vocab adapted. |
| `n8n-reviewer` | §1 KISS, §2 YAGNI, partial §3 DRY, partial §5 guard clauses. |
| `flutter-reviewer`, `mobile-reviewer` | All 5. |
| `bubble-analyst` | Informational cross-ref only. Does not flag (it is an analyst, not a reviewer). |
| `plan-review-loop` | Verify proposed plan does not violate any principle in its code-shape. Dedicated dim. |
| `audit-plan`, `refine-phase` | Light check. Flag only critical. |
| `full-review-loop` | Run all 5 as a check axis alongside `software-fundamentals.md`. |
| Builder agents (`builder`, `ui-builder`, `mobile-builder`, etc.) | All 5 at write time, with measurable cost rule. |

## When NOT to apply

- Exploratory throwaway code (spike branches, `.scratch/`).
- Generated code (migration boilerplate, codegen output).
- Vendor code in `components/ui/`, `node_modules/`, registry installs (covered by `protect-prebuilt-code.md`).
- Tests that intentionally duplicate setup for clarity.

## Cross-references

- `agent-os/standards/global/software-fundamentals.md` (sister standard)
- `agent-os/standards/global/backend-layer-selection.md` (backend layer hierarchy lives here, NOT duplicated inline)
- `agent-os/standards/global/naming-conventions.md` (naming rules live here, NOT duplicated inline)
- `agent-os/standards/global/code-quality.md` (RORO, comment policy, TODOs, anti-AI-slop: the code-craft details this axis does not cover)
- `agent-os/standards/global/outhouse-principle.md` (resilience companion to KISS)
- `agent-os/standards/global/change-burden-of-proof.md` (no-change-without-signal)
- `~/.claude/rules/protect-prebuilt-code.md` (when not to refactor vendor)
- `~/.claude/skills/improve-codebase-architecture/` (operationalizes Fundamental 3 + §4 composition)
- `~/.claude/skills/code-review/SKILL.md` (always-on axis)
- `~/.claude/skills/full-review-loop/SKILL.md` (always-on axis)

## Sources

- "The Pragmatic Programmer" (Thomas & Hunt) - DRY origin.
- "Extreme Programming Explained" (Kent Beck) - YAGNI origin.
- "The Elements of Programming Style" (Kernighan & Plauger) - KISS lineage.
- "Design Patterns" (Gang of Four) - composition over inheritance.
- "Clean Code" (Robert Martin) - guard clauses, fail-fast (with discretion).
- CLAUDE.md user-level lines 73, 91, 126 (priorities + fundamentals + code quality).
