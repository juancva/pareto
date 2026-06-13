---
TITLE: Canonical Module Patterns (Pareto reference library)
AI_CONTEXT: Load BEFORE building a new data module (list/table, cursor feed, search, form/CRUD, detail view). A curated map of the BEST existing module per category so agents build BY ANALOGY from real working code. These are EXAMPLES, not mandates. When a case has no exemplar or an exemplar looks wrong for the situation, SUGGEST the pattern or ASK the human; do not force it. The rigid layer lives in software-fundamentals + the foundations-axis; this doc is the suggestion/exemplar layer.
DEPENDENCIES:
  - ~/.claude/skills/standards/reference/architecture-fundamentals.md
  - .claude/skills/project-standards/reference/supabase-rpc-rls.md
  - .claude/skills/project-standards/reference/database.md
  - .claude/skills/project-standards/reference/database.md
  - .claude/skills/project-standards/reference/database.md
  - .claude/skills/project-standards/reference/frontend-ui.md
  - .claude/skills/project-standards/reference/data-fetching.md
  - ./admin-table-pagination.md
  - ../../decisions/0113-canonical-data-fetching.md
TECH: [nextjs, supabase, react-query]
---

# Canonical Module Patterns (reference library, not a mandate)

## Why this doc exists

When several agents build different features at once, they drift in HOW they build (one uses cursor pagination, another offset; one has accent-insensitive search, another not; one returns the response envelope, another a raw array). This doc is the cure: a curated map of the BEST existing module per category, so an agent builds a new module **by analogy** from real, working, senior-quality code.

**These are EXAMPLES to learn from, not obligations.** The rigid, always-on layer is `~/.claude/skills/standards/reference/architecture-fundamentals.md` (+ software-fundamentals, dev-principles, staff-grade-pareto). This doc is the softer suggestion/exemplar layer: build by analogy, and when a case does not fit any exemplar (or an exemplar looks wrong for the situation), **SUGGEST the pattern or ASK the human**, do not force it.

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
| **File / image upload (staged-until-save)** | **Avatar Uploader + Profile Form** | widget `apps/web/components/admin/avatar-uploader.tsx` · web orchestrator `apps/web/components/account/profile-form.tsx` (`handleSubmit`) · mobile `apps/mobile/src/lib/storage/avatar.native.ts` (`pickAvatar`) + `apps/mobile/src/app/(app)/account.tsx` · upload util `packages/storage/src/avatar.ts` (`uploadAvatar`) · standard `.claude/skills/project-standards/reference/frontend-ui.md` §"Field persistence model" · ADR-0120 |
| **Tabbed settings feature (subtabs + reauth dialogs)** | **Account** | route pages `apps/web/app/(app)/{admin,portal}/account/[[...tab]]/page.tsx` + `(account)/account/[[...tab]]/page.tsx` · shared body `apps/web/components/account/account-route-page.tsx` · tabs `apps/web/components/account/account-tabs.tsx` (Profile/Security/Appearance) · reauth dialogs `change-email-dialog.tsx` + `change-password-dialog.tsx` · server prefetch `account-settings-view.tsx` · per-tab Suspense skeleton `account-page-skeleton.tsx` (`activeTab` selects a body mirroring each tab; standard `.claude/skills/project-standards/reference/frontend-ui.md`) · ADR-0117 (tabs as route segments), ADR-0067 (role-aware routing) |
| **Admin CRUD dialog** | **Edit User Dialog** | `apps/web/components/admin/edit-user-dialog.tsx` · shared validator `@repo/validators` (`adminEditUserSchema`) |
| **Detail / single-record view** | **Audit Log Detail Sheet** | `apps/web/components/admin/audit-log/detail-sheet.tsx` |
| **Realtime surface: Live Query (Mechanism A)** | **NavUser** | seed `apps/web/app/(app)/layout.tsx` (setQueryData + HydrationBoundary, zero extra fetch from the auth guard's row) · consumers `apps/web/components/nav-user.tsx`, `app-sidebar.tsx`, `site-header.tsx` (all read `useProfile()`) · standard `.claude/skills/project-standards/reference/supabase-rpc-rls.md` §"RSC boundary" |
| **Realtime surface: Live Refresh (Mechanism B)** | **Legal pages** | listener `apps/web/components/realtime/realtime-refresh-listener.tsx` (mounted in `apps/web/app/legal/layout.tsx`, scoped) · tag-cached fetch `apps/web/lib/legal/get-legal-page.ts` · `updateTag` in `apps/web/lib/actions/admin/upsert-legal-page.ts` · anon topic policy migration `supabase/migrations/*_legal_pages_realtime_anon.sql` |
| **Dashboard / aggregate widget** | **NONE YET (gap)** | No exemplar exists. ASK the human or propose a new exemplar via `/record-decision` before building. |

### Caveats (read before copying)

- **Profile Form does NOT use React Hook Form.** It uses a manual `useState` + `useServerSyncedField` pattern on purpose (server dirty-sync). Do NOT infer "this repo bans RHF" from it. For a plain form without server-dirty-sync, RHF is fine. This caveat is exactly why exemplars are suggestions with context, not blind copy targets.
- **Dashboard is a gap.** `apps/web/components/dashboard/dashboard-home.tsx` is a placeholder stub. There is no stat card / chart / metric widget anywhere. A builder needing one has no reference: ask the human or design + record it as the new exemplar.
- **File/image upload is STAGED, never eager (ADR-0120).** Selecting or removing a file MUST NOT persist immediately. The widget (`AvatarUploader`) validates client-side (size, MIME), shows a local `URL.createObjectURL` preview, and emits the `File` via `onFileStaged(file)` / `onAvatarRemoved()`. The parent holds the staged `File` and calls `uploadAvatar` (bytes) + the entity mutation (DB) atomically inside the Save handler, so the bytes-to-Storage write is deferred too (not just the DB write): a stable upsert path means uploading on select would overwrite the old file even if the user cancels. Save is dirty-gated and shows a busy state across the upload window (the upload runs before `mutateAsync`, so a plain `isPending` does not cover it: use a local `isSaving` flag). Client checks are UX-only; the real validation (magic bytes, compression, RLS-scoped path) stays server/SDK-side in `uploadAvatar`. Same shape on web and mobile (mobile splits `pickAvatar` out of `pickAndUploadAvatar`).
- **Realtime surfaces: pick ONE mechanism, never both.** Mutable data never travels as a static RSC prop into a client component (golden rule). Live Query is the universal default; Live Refresh only for RSC-pure/anon surfaces. The mutating server action MUST use `updateTag` (hard expire), not `revalidateTag` (Next 16 SWR semantics serve the stale entry to the listener's refresh; verified live 2026-06-10). SSoT: `.claude/skills/project-standards/reference/supabase-rpc-rls.md` §"RSC boundary".
- **Tabbed settings: subtabs are route segments, not local state (ADR-0117).** The 3 area twins (admin/portal/standalone) share one body via `AccountRoutePage` (dedup), each keeping its own `generateMetadata` + `BASE_PATH`; auth gates live in the layouts, not the page. Tab state is driven by the `[[...tab]]` URL segment (so each tab is linkable + breadcrumb-able), validated server-side. Security sub-actions (email/password change) are reauth-first dialogs (`signInWithPassword` re-auth before `updateUser`), and password change calls `signOut({ scope: "others" })` (OWASP session invalidation). Appearance persists the theme immediately (a toggle, the documented exception to staged-until-save).

## What a canonical data module composes (each = pointer to its SSoT standard)

| Concern | SSoT standard |
|---|---|
| Response envelope (flat snake_case) | `.claude/skills/project-standards/reference/supabase-rpc-rls.md` |
| Search (debounce + minLength=3 + `placeholderData`) | `.claude/skills/project-standards/reference/database.md` |
| Accent-insensitive (`immutable_unaccent` + GIN) | `.claude/skills/project-standards/reference/database.md` |
| Pagination (offset vs cursor) | `.claude/skills/project-standards/reference/frontend-ui.md` + `.claude/skills/project-standards/reference/database.md` |
| Default sort | `created_at DESC` (offset) / `created_at DESC, id DESC` (cursor) |
| Filter by main fields | the entity's principal columns (role, status, email, ...) |
| Data fetching (queryOptions factory) | `.claude/skills/project-standards/reference/data-fetching.md` (ADR-0113) |
| Realtime (non-optional) | `.claude/skills/project-standards/reference/supabase-rpc-rls.md` |
| URL state | nuqs `useQueryStates` (see admin-users `search-params.ts`) |

## How agents use it (3 tiers, suggestion tone)

- **Builders:** building a list / table / feed / form / detail? Open the matching exemplar, read the current code, build by analogy. Honor the caveats. No exemplar for your case (e.g. dashboard)? Suggest a pattern or ask the human; do not invent a divergent one silently.
- **Reviewers:** a new module that diverges from its exemplar -> **SUGGEST** the canonical pattern (severity `nice-to-have`, or `should-fix` if it will cost real rework). Escalate to `should-fix` only for correctness/security patterns (response-envelope shape, RLS-scoped filter, accent search on user text). Never a hard block on style.
- **Tier 1** = the must-have set above (non-negotiable WHAT a data module needs). **Tier 2** = shape parity with the exemplar (same hook/RPC/envelope structure); deviations flagged with their trade-off. **Tier 3** = a genuinely new category (not list/table/feed/form/detail) -> propose a NEW exemplar via `/record-decision`, do not force-fit an unrelated example.

## Maintenance

- New canonical-quality module shipped for a category that had a gap (e.g. a real dashboard) -> add it here as the exemplar and remove the gap note.
- A named exemplar refactored -> re-verify it still demonstrates every must-have; if not, that is the highest-priority fix.
- This doc is project-specific (cites Pareto code). Forks inherit it via the template and re-point the paths to their own modules.
