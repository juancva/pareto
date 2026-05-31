---
TITLE: Canonical Module Patterns (Pareto reference library)
AI_CONTEXT: Load BEFORE building a new data module (list/table, cursor feed, search, form/CRUD, detail view). A curated map of the BEST existing module per category so agents build BY ANALOGY from real working code. These are EXAMPLES, not mandates. When a case has no exemplar or an exemplar looks wrong for the situation, SUGGEST the pattern or ASK the human; do not force it. The rigid layer lives in software-fundamentals + the foundations-axis; this doc is the suggestion/exemplar layer.
DEPENDENCIES:
  - ../../../agent-os/standards/global/review-foundations-axis.md
  - ../../../agent-os/standards/supabase/response-envelope.md
  - ../../../agent-os/standards/database/search-progressive-upgrade.md
  - ../../../agent-os/standards/database/accent-insensitive-search.md
  - ../../../agent-os/standards/database/cursor-pagination.md
  - ../../../agent-os/standards/frontend/pagination.md
  - ../../../agent-os/standards/global/data-fetching-strategy.md
  - ./admin-table-pagination.md
  - ../../decisions/0113-canonical-data-fetching.md
TECH: [nextjs, supabase, react-query]
---

# Canonical Module Patterns (reference library, not a mandate)

## Why this doc exists

When several agents build different features at once, they drift in HOW they build (one uses cursor pagination, another offset; one has accent-insensitive search, another not; one returns the response envelope, another a raw array). This doc is the cure: a curated map of the BEST existing module per category, so an agent builds a new module **by analogy** from real, working, senior-quality code.

**These are EXAMPLES to learn from, not obligations.** The rigid, always-on layer is `agent-os/standards/global/review-foundations-axis.md` (+ software-fundamentals, dev-principles, staff-grade-pareto). This doc is the softer suggestion/exemplar layer: build by analogy, and when a case does not fit any exemplar (or an exemplar looks wrong for the situation), **SUGGEST the pattern or ASK the human**, do not force it.

## Why it stays correct over time (dynamic, not a snapshot)

- **DRY by reference:** the must-have list below POINTS to each pattern's SSoT standard. When `search-progressive-upgrade`, `accent-insensitive-search`, `response-envelope`, etc. improve, this doc improves automatically (it does not copy them).
- **The exemplars are LIVE code paths:** polishing the named module upgrades the example. Do not paste frozen snippets here; cite the file so the reader reads current code.
- **Polish cadence:** refined on the `polish-template --clarity` cadence. If a pattern standard changes, re-verify the named exemplar still demonstrates it; if the exemplar drifted, fixing it is the highest-priority change (the analogy target must stay correct).

## Reference implementations (build by analogy from these)

Ground truth verified 2026-05-30. Open the exemplar, read the CURRENT code, imitate its shape.

| Category | Exemplar (imitate this) | Canonical files |
|---|---|---|
| **Offset list/table** ("Page X of Y") | **Admin Users** | UI `apps/web/components/admin/admin-users-table.tsx` · page `apps/web/app/(app)/admin/users/page.tsx` · thin hook `packages/hooks/src/use-admin-users.ts` · queryOptions `packages/hooks/src/queries/admin-users.ts` · RPC `public.get_admin_users` |
| **Cursor feed** (unbounded, keyset, append) | **Admin Audit Logs** | UI `apps/web/components/admin/admin-audit-log-table.tsx` · queryOptions `packages/hooks/src/queries/admin-audit-logs.ts` · thin hook `packages/hooks/src/use-admin-audit-logs.ts` · RPC `public.get_admin_audit_logs` |
| **Search over user text** (debounce + accents) | **`SearchInput` + Admin Users** | component `apps/web/components/data-table/search-input.tsx` · best integration `apps/web/components/admin/admin-users-table.tsx` · RPC search block in `get_admin_users` |
| **Self-edit form** | **Profile Form** | `apps/web/components/account/profile-form.tsx` · dirty-sync hook `packages/hooks/src/use-server-synced-field.ts` (CAVEAT below) |
| **Admin CRUD dialog** | **Edit User Dialog** | `apps/web/components/admin/edit-user-dialog.tsx` · shared validator `@pareto/validators` (`adminEditUserSchema`) |
| **Detail / single-record view** | **Audit Log Detail Sheet** | `apps/web/components/admin/audit-log/detail-sheet.tsx` |
| **Dashboard / aggregate widget** | **NONE YET (gap)** | No exemplar exists. ASK the human or propose a new exemplar via `/record-decision` before building. |

### Caveats (read before copying)

- **Profile Form does NOT use React Hook Form.** It uses a manual `useState` + `useServerSyncedField` pattern on purpose (server dirty-sync). Do NOT infer "this repo bans RHF" from it. For a plain form without server-dirty-sync, RHF is fine. This caveat is exactly why exemplars are suggestions with context, not blind copy targets.
- **Dashboard is a gap.** `apps/web/components/dashboard/dashboard-home.tsx` is a placeholder stub. There is no stat card / chart / metric widget anywhere. A builder needing one has no reference: ask the human or design + record it as the new exemplar.

## What a canonical data module composes (each = pointer to its SSoT standard)

| Concern | SSoT standard |
|---|---|
| Response envelope (flat snake_case) | `agent-os/standards/supabase/response-envelope.md` |
| Search (debounce + minLength=3 + `placeholderData`) | `agent-os/standards/database/search-progressive-upgrade.md` |
| Accent-insensitive (`immutable_unaccent` + GIN) | `agent-os/standards/database/accent-insensitive-search.md` |
| Pagination (offset vs cursor) | `agent-os/standards/frontend/pagination.md` + `agent-os/standards/database/cursor-pagination.md` |
| Default sort | `created_at DESC` (offset) / `created_at DESC, id DESC` (cursor) |
| Filter by main fields | the entity's principal columns (role, status, email, ...) |
| Data fetching (queryOptions factory) | `agent-os/standards/global/data-fetching-strategy.md` (ADR-0113) |
| Realtime (non-optional) | `agent-os/standards/supabase/realtime-by-default.md` |
| URL state | nuqs `useQueryStates` (see admin-users `search-params.ts`) |

## How agents use it (3 tiers, suggestion tone)

- **Builders:** building a list / table / feed / form / detail? Open the matching exemplar, read the current code, build by analogy. Honor the caveats. No exemplar for your case (e.g. dashboard)? Suggest a pattern or ask the human; do not invent a divergent one silently.
- **Reviewers:** a new module that diverges from its exemplar -> **SUGGEST** the canonical pattern (severity `nice-to-have`, or `should-fix` if it will cost real rework). Escalate to `should-fix` only for correctness/security patterns (response-envelope shape, RLS-scoped filter, accent search on user text). Never a hard block on style.
- **Tier 1** = the must-have set above (non-negotiable WHAT a data module needs). **Tier 2** = shape parity with the exemplar (same hook/RPC/envelope structure); deviations flagged with their trade-off. **Tier 3** = a genuinely new category (not list/table/feed/form/detail) -> propose a NEW exemplar via `/record-decision`, do not force-fit an unrelated example.

## Maintenance

- New canonical-quality module shipped for a category that had a gap (e.g. a real dashboard) -> add it here as the exemplar and remove the gap note.
- A named exemplar refactored -> re-verify it still demonstrates every must-have; if not, that is the highest-priority fix.
- This doc is project-specific (cites Pareto code). Forks inherit it via the template and re-point the paths to their own modules.
