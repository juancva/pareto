---
ID: ADR-0114
TITLE: Clarity Triad Quality Lens (deep modules measured by 7 binary proxies; dependency-cruiser over graphify)
AI_CONTEXT: Load when reviewing or writing code for clarity/complexity, judging whether a module/hook/RPC/component is "clear enough", choosing how to measure indirection objectively, or extending a reviewer with the junior test. Records why clarity is one principle with three payoffs (maintainer, newcomer human, AI reader), measured by 7 binary pass/fail proxies instead of a fuzzy judgment, and why dependency-cruiser (not graphify) is the indirection tool.
DEPENDENCIES:
  - agent-os/standards/global/software-fundamentals.md
  - agent-os/standards/global/dev-principles.md
  - agent-os/standards/global/staff-grade-pareto.md
TECH: [global, nextjs, supabase]
---

# 0114. Clarity Triad Quality Lens (deep modules measured by 7 binary proxies; dependency-cruiser over graphify)

**Date:** 2026-05-30
**Status:** accepted

## Context and Problem Statement

The ecosystem covered clarity only from the AI-as-reader angle (Code-as-Context) and
from the technical angle (KISS, naming, deep modules), never from "a human new to the
code understands it". For a forkable template (Staff-grade Pareto, target 20-80) the
miss is real: a junior dev or no-coder who forks the template must read, maintain, and
extend it. Five investigations confirmed the unified concept (Ousterhout / Pocock) was
not stated anywhere as one idea: it was fragmented across `software-fundamentals` F3,
`code-as-context`, `staff-grade-pareto`, and `find-dead-weight`. There were also ~18
real complexity examples in Pareto (e.g. `update_my_profile` 9-param RPC with dual
null-means-keep semantics readable only via the TS, the profile flow spanning 6 files,
`account.tsx` mobile holding 11 pieces of state for a 3-field form, `relativeTime`
duplicated web/mobile, `DataTable` with 14 props): ground truth that the lens must catch.

A second, narrower question: how to measure "indirection" (file hops to follow a flow)
objectively rather than by eye.

## Considered Options

### The lens

- **Clarity Triad as one principle with three payoffs + 7 binary proxies (chosen)** -- codify in `software-fundamentals` F3; reviewers cite the violated proxy by number.
- **A new standalone standard** -- rejected: it is an elaboration of F3 (deep modules), not a new fundamental; a separate file would fragment the SSoT further.
- **Leave clarity to reviewer judgment** -- rejected: "is it clear?" is the fuzzy call that produces inconsistent, non-actionable findings.

### Indirection measurement tool

- **dependency-cruiser (chosen)** -- deterministic fan-in/out + cycle + path-hop analysis over the TS module graph; mature, scriptable, version-pinnable.
- **graphify** -- rejected: builds a knowledge graph via LLM, non-deterministic, aimed at mixed corpora, not a reproducible metric.
- **ts-morph custom BFS** -- deferred (YAGNI): only build a depth script if dependency-cruiser cannot express the "<= 3 hops" rule. Do not build by default.

## Decision Outcome

**Chosen:** the Clarity Triad lens, codified in `software-fundamentals` F3, with `dependency-cruiser` as the indirection tool.

1. **One principle, three payoffs.** A deep module (Ousterhout: simple interface over rich implementation) is at once easy to change (complexity encapsulated), readable by a junior dev or no-coder from the interface alone, and lets an AI generate correct code by analogy. Complexity is the common enemy. "Confusing to a newcomer" is a defect, not taste.

2. **7 binary proxies (pass/fail), not a fuzzy judgment.** (1) module depth, (2) indirection <= 3 file hops, (3) gray-box test, (4) ubiquitous language, (5) easy-to-test = easy-to-understand, (6) WHY present / WHAT absent, (7) single canonical pattern per concern. A finding cites the violated proxy by number. SSoT text lives in `software-fundamentals.md` F3.

3. **The junior test** is the reviewer heuristic complementary to the deletion test: could a junior or no-coder understand the module from its interface without reading the implementation? The deletion test finds pass-through shallowness; the junior test finds interfaces that leak complexity to the reader.

4. **Severity reuses the polish-template Tiers:** Tier 1 = proxy violated with a no-behavior-change fix; Tier 2 = shallow->deep refactor with a real trade-off; Tier 3 = interface/architecture change (handoff to `/improve-codebase-architecture`, which requires a grill).

5. **dependency-cruiser over graphify** for objective indirection. Monorepo caveat (Next.js + Expo + `packages/` + `@/` alias) means a non-trivial depcruise config (tsConfig + path-alias resolve); budget that setup when the `/clarity-census` engine lands (Ola B).

### Consequences

- `software-fundamentals` F3 (canonical `~/.claude/...` + Pareto mirror) now carries the concept + proxies; `staff-grade-pareto`, `dev-principles`, `pocock-fundamentals`, and both CLAUDE.md files cross-reference it; `code-review` Principle 0, `frontend-review`, `db-review`, `architecture-reviewer`, and `refactorer` apply the junior test.
- "Junior" now has two senses: junior-*quality* (reject) and junior-*comprehension* (require). Both hold at once for staff-grade.
- Ola B builds the `/clarity-census` engine and the `polish-template --clarity` mode on top of this decision; the depcruise-over-graphify choice is locked here so the engine is built on a settled foundation.
