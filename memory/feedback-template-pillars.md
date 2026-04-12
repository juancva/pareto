---
name: Template Non-Negotiable Pillars
description: Blueprint is a forkable boilerplate, so slop propagates. Every change must pass 4-pillar check at senior/Staff Engineer level.
type: feedback
---

Blueprint = forkable boilerplate. Any slop, weak solution, or shortcut propagates to every fork. Therefore every change must pass 4 non-negotiable pillars at senior + Product-Minded Staff Engineer level:

1. **Performance** — cache by default, measure TTFB/LCP, no extra round-trips, Suspense + loading.tsx, prefetch where it helps.
2. **Security** — server-side validation, RLS INSERT/UPDATE parity, never trust the frontend, principle of least privilege, redirect allowlists.
3. **Modularity** — SSoT, RPC-first (no `supabase.from()` in client), dependencies inward, margin-free composable components, no business logic in UI.
4. **Scalability** — query patterns that survive 1M+ rows, GIN-friendly search, pagination + DTO tiers, stateless functions.

**Why:** Blueprint is the fork base for every future personal project. A junior shortcut here becomes a junior shortcut in 10 forks. The cost of slop is multiplied; the cost of doing it right once is paid once.

**How to apply:** When in doubt, choose correct over shippable, but make correct also fast. No weak solutions. If the only path looks like a workaround, stop and explain with evidence why it is actually correct, or escalate. Reviewers (code-reviewer, security-reviewer, frontend-reviewer, db-reviewer, architecture-reviewer) should hold this bar regardless of feature size.
