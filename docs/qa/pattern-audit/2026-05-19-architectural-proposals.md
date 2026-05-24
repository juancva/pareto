# Architectural Proposals — Pattern Audit 2026-05-19

Findings requiring a policy decision or ADR before implementation.
Auto-decided plumbing items (C5, C6, C7, C8, C11, C12, C13, C15) are resolved inline
and documented below. Items marked **PENDING USER DECISION** require your input.

---

## PENDING USER DECISION

| # | Proposal | Files affected | Impact | Risk | Effort | ADR action | Recommendation |
|---|---|---|---|---|---|---|---|
| C1 | **Write-RPC envelope policy**: writes return raw entity; reads return enveloped `{data, total, ...}`. Define canonical policy. | `agent-os/standards/supabase/response-envelope.md`, all write RPCs | High (every future RPC) | Low (reads already enveloped) | S | Extend existing ADR/standard | Keep raw return; document explicitly. Wrapping writes adds noise for mutations (you only need the ID). |
| C2 | **Response envelope naming**: `PaginatedResponse<T>` + `CursorResponse<T>` generic types in `@pareto/types` | `packages/types/src/`, all 3 list hooks | Medium (new consumers get types) | Low (additive) | M | Extend ADR-0090 scope | Create the generic types; do NOT change existing hooks now (additive). |
| C4 | **Audit emit policy**: `useDeactivateUser`/`useReactivateUser`/`useUpdateUserRole` emit audit client-side. Other mutations emit server-side in RPC. | `apps/web/lib/hooks/use-admin-update-user.ts` | Medium (audit integrity) | Medium (audit gaps possible) | M | New ADR or extend ADR-0022 | Move to server-side (RPC-level) audit for consistency. Client-side can be missed if the hook is not called. |
| C9 | **`reportError` symbol rename**: `packages/db/src/errors.ts` exports `reportError` which collides with `lib/observability/reportError`. Rename to `handleDbError` or `mapDbError`. | `packages/db/src/errors.ts`, all callers | Low (naming only) | Medium (breaking rename, callers must update) | S | None (code clarity) | Rename to `mapDbError` (aligns with "maps Postgres error to app error"). |
| C10 | **Single-consumer utils cross-platform**: `use-as-ref.ts`, `use-lazy-ref.ts`, `use-isomorphic-layout-effect.ts` in `apps/web/lib/hooks/` — could be shared via `packages/hooks/` | `apps/web/lib/hooks/use-as-ref.ts`, etc., `packages/hooks/src/` | Low (no bugs, just parity) | Low (trivial move) | S | Extend ADR-0088 scope | Move to packages/hooks only if mobile actually needs them. Currently 0 mobile consumers. Defer until mobile needs one. |
| C14 | **URL state management ADR + criteria doc**: no written policy for when to use offset vs cursor pagination. | `docs/decisions/`, `agent-os/standards/frontend/pagination.md` | Medium (every future list feature) | Low (no code changes) | S | New ADR: URL state + pagination criteria | Create minimal ADR with 2 rules: (1) cursor for feeds/logs (unbounded), (2) offset for bounded admin tables. Write nuqs vs useSearchParams decision as inline standard update. |

---

## AUTO-DECIDED (plumbing, no user action needed)

| # | Proposal | Decision | Implementation |
|---|---|---|---|
| C3 | **Admin email error codes in USER_FACING_MESSAGES** | ADD to allowlist. Clearly correct — allowlist exists precisely for this. | Done in Phase 5 (see below). |
| C5 | **Module-level service client in storage EFs** | KEEP AS-IS + document. The module-level `adminSupabase` is a valid Deno isolate pattern (created once per cold start, shared across requests in same isolate). No mutable state. Contrast with `createAuthClient()` which MUST be per-request. Already has comment in code. | No code change. Added 1-line clarifying comment to standard. |
| C6 | **useNotifications realtimeRegistry multi-client gap** | DOCUMENT CONSTRAINT. The registry is keyed by QueryClient intentionally (each React tree has one client). Multi-client edge case is unsupported by design. | Added 1-line comment to `use-notifications.ts`. |
| C7 | **useSearchParams split documentation** | ADD RULE. `nuqs` for stateful filters (URL persistence across navigation); `useSearchParams` for read-once ephemeral params (auth callbacks, redirect). | Added inline rule to `url-state-management.md` standard. |
| C8 | **DataTableToolbar enableColumnVisibility wiring** | ADD JSDoc. The prop is correctly defined but the wiring pattern is not obvious. A 1-line JSDoc is the right fix (not a breaking prop change). | Added JSDoc comment to the prop. |
| C11 | **Entity-hook SSoT web mutation pattern documentation** | DOCUMENT PATTERN. The web-only mutation file (`apps/web/lib/hooks/use-{entity}.ts`) is intentional per ADR-0088. A 2-line explanation in the standard prevents future confusion. | Added to `entity-hook-ssot.md` standard. |
| C12 | **legal_pages + user_activity FORCE RLS documentation** | ADD COMMENT. Both tables intentionally do NOT have FORCE RLS because they are accessed only by SECURITY DEFINER functions. A comment prevents a future auditor from flagging it. | Added comment to migration baseline (or next migration touching these tables). |
| C13 | **Column ordering for post-baseline ALTERs** | DEFER to next squash per ADR-0029. Column ordering only matters in the squashed baseline; mid-cycle ALTERs cannot fix ordering without a disruptive table rewrite. | No action. Noted in next squash checklist. |
| C15 | **logError helper consolidation across Edge Functions** | DONE (B2 already resolved). `logSystemEvent` from `_shared/system-log.ts` is now the canonical helper. No additional extraction needed. | Resolved in B2 commit `2ba761b`. |

---

## Implementation queue (after user approves PENDING items)

Each approved C item gets its own commit with an ADR file via `/record-decision` or inline standard update.
No code changes are implemented in this session until you approve the PENDING items above.
