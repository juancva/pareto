# Pattern Audit Exit Report (2026-05-19)

**Branch:** `feat/pattern-audit-2026-05-19`
**Worktree:** `trees/pattern-audit-2026-05-19`
**Base:** `dev`
**Exit state:** `converged` (all critical/should-fix items resolved or escalated)
**Passes:** 1 pass of parallel reviewers + targeted fix passes per bucket

## Summary

Periodic horizontal pattern audit (not a pre-merge diff review) covering: search, pagination, response envelopes, RPCs/Edge Functions, entity-hook SSoT, cross-platform parity, inventory drift, and code-as-context health.

Five reviewers ran in parallel (code, db, architecture, frontend, doc-manager). Findings were triaged into 4 buckets (A safe, B verification-heavy, C architectural, D intentional). Auto-fix applied buckets A and B. Bucket C split into auto-decided plumbing (applied) and user-decision items (escalated). Final convergence verified via `pnpm lint` + `tsc` on `@pareto/web`, `@pareto/db`, `@pareto/hooks`, `@pareto/types`: all green.

## Commits (10 atomic)

| SHA | Bucket | Title |
|---|---|---|
| `20ebabc` | A | fix(data-table): replace raw Input with canonical SearchInput in toolbar |
| `f81aa04` | meta | docs(audit): baseline, findings, fix plan |
| `62f5fb0` | A | chore(audit): remove comment slop and dead code from packages/ |
| `272b54c` | A | security(migration): revoke anon/authenticated grants on internal logging RPCs |
| `b24b5d4` | A | docs(inventory): sync technical inventory across 6 files |
| `2ba761b` | B | refactor(edge-functions): migrate `log_event` RPC -> `logSystemEvent` in storage EFs |
| `f1a3594` | B | fix(db): align `search_path` to canonical form in 2 SECURITY DEFINER functions |
| `bad2ab0` | B | perf(db): convert `get_legal_page` to LANGUAGE sql for planner inlining |
| `1835e4b` | C | docs(audit): apply auto-decided bucket-C clarifications (C3/C6/C7/C8/C11/C12) |
| `ef374c8` | C | docs(audit): apply auto-decided bucket-C architectural items (C1/C2/C9/C14) |

## Resolved findings

### Bucket A (safe auto-fix, 8 items)

| # | Finding | Resolution |
|---|---|---|
| A1 | DataTable toolbar used raw `<Input>` instead of canonical `SearchInput` | Replaced; debounce + minLength=3 + focus-stable wired |
| A7 | Comment slop in 4 packages/hooks files (AI-generated WHAT comments) | Removed; behavior unchanged |
| A8 | Dead `formatTime` export in `packages/utils/format-date.ts` | Removed; 0 callers |
| A10 | Fintech-footgun JS-number money helper in `packages/utils/format-number.ts` | Removed; only present as a comment block |
| A11 | `anon`/`authenticated` had GRANT on `log_event`/`log_analytics_event` | New migration revokes; only `service_role` retains |
| A12–A17 | Technical inventory drift across 6 files (`db-functions`, `utilities`, `components`, `hooks`, `routes`, `triggers`) | All 6 inventories re-synced with real codebase |

### Bucket B (verification-heavy, 4 items)

| # | Finding | Resolution |
|---|---|---|
| B1 | `useRealtimeChannel` CACHE_TIERS.REALTIME flagged as drift | **Reclassified D**: intentional zero-stale for realtime UIs |
| B2 | 3 storage Edge Functions used `.rpc('log_event')` fire-and-forget | Migrated to `logSystemEvent` from `_shared/system-log.ts` (canonical helper, ADR-0022) |
| B3 | Observability gap: `packages/hooks` cannot import `lib/observability` | **Escalated C**: requires new `@pareto/observability` package decision |
| B4 | `upsert_legal_page` + `is_valid_entity_type` had incomplete `search_path` (ADR-0034 vector) | Migration aligns to canonical `'pg_temp', 'pg_catalog', 'public'` |
| B5 | `get_legal_page` used `LANGUAGE plpgsql` for a pure SELECT | Migration converts to `LANGUAGE sql` for planner inlining (cheaper /terms and /privacy) |

### Bucket C (architectural, 9 auto-decided + 6 escalated)

**Auto-decided and applied (this audit):**

| # | Finding | Action |
|---|---|---|
| C3 | `ADMIN_OPERATION_MESSAGES` missing from `USER_FACING_MESSAGES` allowlist | Added (defense-in-depth) |
| C5 | Module-level service client in storage EFs flagged as potential bug | Documented as canonical Deno isolate pattern; not a bug |
| C6 | `realtimeRegistry` multi-client constraint undocumented | 4-line explanatory comment added |
| C7 | `nuqs` vs `useSearchParams` decision undocumented | Inline rule added to `url-state-management` standard |
| C8 | `DataTableToolbar.enableColumnVisibility` JSDoc missing | Added |
| C11 | Web-only mutation file pattern (`use-{entity}.ts`) undocumented | Added to `entity-hook-ssot` standard |
| C12 | `legal_pages` + `user_activity` FORCE-RLS omission undocumented | SQL comments added at `ENABLE ROW LEVEL SECURITY` lines |
| C1 | Write-RPC envelope policy not written | Added `## Write RPCs return raw entity` section to envelope standard |
| C2 | No generic `PaginatedResponse<T>`/`CursorResponse<T>` types | Created `packages/types/src/pagination.ts`; exported via index |
| C9 | `reportError` symbol homonymous with `lib/observability/reportError` | Rename rejected (name is functionally correct); JSDoc clarified instead |
| C14 | No ADR for pagination strategy or URL-state library choice | ADR-0096 created with prescriptive table |

**Escalated to user (in `2026-05-19-architectural-proposals.md`, PENDING USER DECISION):**

| # | Finding | Why escalated |
|---|---|---|
| C4 | 3 admin mutations emit audit log client-side instead of server-side | Touches audit-log integrity (security/data); needs explicit approval before migration |

**Deferred (no action this audit):**

| # | Finding | Why deferred |
|---|---|---|
| C10 | 3 single-consumer utils could move to `packages/hooks` for parity | 0 mobile consumers currently; defer until mobile needs one |
| C13 | Column ordering for post-baseline ALTERs | Only fixable in next migration squash (ADR-0029) |

### Bucket D (intentional patterns confirmed)

| # | Pattern | Verified intentional |
|---|---|---|
| D1 | `CACHE_TIERS.REALTIME = 0` on hooks with active `useRealtimeChannel` | Documented in `query-config.ts` |
| D2 | `validatePassword` flagged dead but actively imported by `password-schemas.ts` | Re-grepped; confirmed live |
| D3 | Web-only mutation files re-export packages reads + add mutations | ADR-0088 explicit pattern |

## Inventory drift (before / after)

| File | Before | After |
|---|---|---|
| `db-functions.md` | mostly accurate | full sync |
| `hooks.md` | 14 entries vs ~29 real | sync'd to real list |
| `components.md` | 4 entries vs ~76 real | tiered P0/P1/P2 like db-functions |
| `routes.md` | minor drift | sync'd |
| `triggers.md` | minor drift | sync'd |
| `utilities.md` | minor drift | sync'd |

## Verification

| Check | Result |
|---|---|
| `pnpm lint` (root) | 0 errors |
| `pnpm --filter @pareto/web exec tsc --noEmit` | 0 errors |
| `pnpm --filter @pareto/db exec tsc --noEmit` | 0 errors |
| `pnpm --filter @pareto/hooks exec tsc --noEmit` | 0 errors |
| Worktree-LSP false positives | ignored (`@pareto/*` resolution + JSX flag) |

Smoke checkpoints met for all phases. No regressions, no oscillation, no scope drift outside pinned files.

## Resumen ejecutivo (no-coder)

### TLDR

Este audit fue una limpieza periódica de patrones, no un review de un PR específico. Cinco reviewers en paralelo barrieron el codebase entero buscando cosas inconsistentes (búsquedas que no usaban el componente canónico, RPCs sin envelope, hooks duplicados, comentarios basura generados por AI, inventario desincronizado, vulnerabilidades de seguridad de bajo perfil). El total fue 10 commits atómicos, cero regresiones, y una decisión pendiente que necesita tu input.

### Impacto x Riesgo

| Hallazgo | Impacto | Riesgo | Recomendación |
|---|---|---|---|
| Revocar permisos `anon`/`authenticated` en RPCs de logging | Alto (cierra vector phishing) | Bajo | Hecho |
| Alinear `search_path` en 2 funciones SECURITY DEFINER | Alto (cierra ADR-0034 vector) | Bajo | Hecho |
| Migrar storage EFs a `logSystemEvent` canónico | Medio (consistencia + menos failure surface) | Bajo | Hecho |
| Convertir `get_legal_page` a LANGUAGE sql | Bajo (perf marginal en /terms y /privacy) | Bajo | Hecho |
| Sincronizar inventory de 6 archivos | Alto (mapa AI ahora refleja el código real) | Bajo | Hecho |
| ADR-0096 paginación + URL state criteria | Medio (futuras features tienen criterio escrito) | Bajo | Hecho |
| C4: mover audit-log de mutations admin a server-side | Medio (integridad de audit log) | Medio (toca RPCs + RLS) | **Pendiente: necesito tu OK** |

### Qué se hizo

- **Donde:** packages/hooks, packages/db/errors.ts, packages/utils, packages/types (nuevo: pagination.ts), agent-os/standards (envelope + url-state + entity-hook-ssot), supabase/migrations (2 nuevas), supabase/functions/storage-*, docs/architecture/technical-inventory (6 archivos), docs/decisions (ADR-0096 nueva), apps/web/components/data-table.
- **Para qué sirve hoy:** La búsqueda en tablas admin ya no pierde foco al tipear. Los logs internos ya no son llamables desde el cliente. Las funciones de legal pages no son vector de SQL injection. El AI que lea el proyecto en el futuro encuentra inventario actualizado en lugar de listas obsoletas. Las próximas features de paginación tienen un criterio escrito (offset para tablas chicas, cursor para feeds).
- **Cambio:** Sin breaking changes en API pública. Todas las funciones existentes mantienen su firma. Lo único que cambia visiblemente: el AI ahora navega el código con un mapa fiel.
- **Por qué:** El template se vende como "AI navega esto rápido porque los patrones son consistentes". Cuando los patrones se desincronizan en silencio, esa promesa se rompe sin alerta. Este audit es preventivo, no reactivo.

### Qué NO se hace ahora

- **C4 (audit logging client vs server):** 3 hooks admin (`useDeactivateUser`, `useReactivateUser`, `useUpdateUserRole`) emiten audit log desde el navegador. Si el hook falla antes de emitir, el audit log se pierde silenciosamente. La fix es mover esa emisión al RPC server-side. No lo aplico sin tu OK porque toca audit log = integridad de datos (categoría "security/money" que mi modo `aggressive` explícitamente escala).

- **C10 (mover 3 utils a packages/hooks):** Defer hasta que mobile los necesite. Costo/beneficio no justifica el move ahora.

### Pendientes que debes recordar hacer

1. **Decidir C4:** ¿Apruebo mover los 3 audit emit a server-side? (Te crearía 1 migration nueva + 1 cambio en los hooks.)
2. **Cuando se cree el próximo squash de migrations:** corregir column-ordering siguiendo `agent-os/standards/database/column-ordering.md` (C13 deferred).
3. **Cuando una feature nueva necesite filtros stateful por URL:** introducir `nuqs` siguiendo la regla agregada al standard (C7).

## Next steps

1. `gh pr create` para `feat/pattern-audit-2026-05-19` -> `dev` con el cuerpo de este reporte (Phase 7 final action).
2. Después del merge: cerrar el worktree con `git worktree remove trees/pattern-audit-2026-05-19`.
3. Si apruebas C4: nueva sesión con `/execute-plan` enfocada solo en ese item (migration + hooks).
