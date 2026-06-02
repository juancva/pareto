# Staff-grade Pareto

> **Enforced by:** Product-Minded Staff Engineer

Apply Staff Engineer-level quality with Pareto discipline: cover 80% of real-world cases with 20% of effort, but make that 20% excellent. This is the canonical quality bar for all projects.

**Short tagline:** "Staff-grade Pareto: senior-quality floor, lean effort."

---

## What It Means

- **Staff-grade** = the level of an experienced Staff Engineer (the senior+ individual contributor ceiling in US tech, just below engineering management). Code is performant, secure, modular, and scalable by default.
- **Pareto** = cover 80% of real-world app needs with 20% of the effort. Lean scope, opinionated defaults, no enterprise ceremony.
- **The floor is excellent, not the ceiling.** The minimum acceptable quality is already high; every new piece of work inherits that floor.

**En espanol:** calidad nivel Staff Engineer aplicada con esfuerzo Pareto. El piso ya es excelente, no es el techo. Nunca enterprise (sin ceremonia), nunca junior (sin slop).

---

## The 4 Pillars

Every change must pass all four:

| Pillar          | What it means                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Performance** | Cache by default, no extra round-trips, measure TTFB/LCP, use Suspense + loading states, prefetch on hover                                        |
| **Security**    | Server-side validation, RLS INSERT/UPDATE parity, never trust the frontend, least privilege, validate at system boundaries                        |
| **Modularity**  | SSoT for all constants and types, RPC-first (no direct DB from frontend), deps inward, margin-free composable components, no business logic in UI; deep modules (simple interface over rich implementation) clear enough that a junior dev or no-coder grasps the interface without reading the implementation (Clarity Triad, see `global/software-fundamentals` F3) |
| **Scalability** | Query patterns that survive 1M+ rows, GIN-friendly search, paginated lists, stateless functions, DTO tiers                                        |

A change that weakens any pillar without explicit justification does not ship.

---

## Staff-grade vs Enterprise vs Junior

```
JUNIOR (below bar)          STAFF-GRADE (target)         ENTERPRISE (over bar)
--------------------         --------------------          ----------------------
Copy-paste patterns          Reusable abstractions         Abstraction frameworks
Insecure defaults            Secure by default             Security committees
"Good enough" workarounds    Correct solution, first try   RFCs for every decision
No error handling            Handles known failure modes   Error handling committees
Hardcoded values             SSoT config                   Config-as-code pipelines
No tests for critical paths  TDD for auth + payments       100% coverage mandate
```

**Rule:** If a solution looks like the "junior" column, reject it. If it looks like the "enterprise" column, reject it. Target the middle column.

**Two senses of "junior" (do not conflate):** the table above rejects junior-*quality* output (slop, copy-paste, insecure defaults). The Clarity Triad (`global/software-fundamentals` F3) sets the opposite polarity as a *requirement*: code must be junior-*comprehensible*, clear enough that a junior dev or no-coder understands the interface without reading the implementation. Staff-grade means both at once: senior-quality AND newcomer-readable. The same clarity that lets a junior read the interface is what lets an AI generate correct code by analogy.

---

## When to Invoke This Standard

**During code review:** For every change, ask: "Does this meet the staff-grade floor on all 4 pillars?" If no, flag as `[quality: critical]` with a concrete fix.

**During planning/spec review:** Flag tasks that produce junior-column output (workarounds, insecure defaults, copy-paste patterns) or enterprise-column output (premature abstractions, unnecessary ceremony).

**In PR descriptions and ADRs:** Use "staff-grade Pareto" as the label when justifying a design decision. Example: "Using RPC-first here is the staff-grade choice: modularity + security in one pattern."

**In user-facing docs (README, fork docs, template-capabilities):** Always pair the short label with the bilingual explanation. "Staff-grade" alone is US tech jargon; readers who don't work in US tech companies may not recognize the level it implies.

---

## Rules

- Never ship a weak solution as a workaround. The correct solution IS the implementation. See `global/code-quality`.
- No premature abstractions (YAGNI), but also no copy-paste at 3+ occurrences (DRY). See `global/code-quality`.
- Security is always P0: no feature ships without passing the Security pillar. See `global/security-first`.
- Performance is measurable: claim "performant" only with evidence (benchmark, profiler output, or known pattern). See `global/monitoring-health-checks`.
- Default-excellent: the minimum bar is already high. Raising it further is optional. Lowering it is not.

**See also:** `global/code-quality`, `global/security-first`, `global/safe-refactoring`, `global/software-fundamentals`
