# Plan: Role-Based Routing via app_role JWT Claim

**Spec source:** ADR-0129 (`docs/decisions/0129-role-in-jwt-claim-routing.md`) + premortem deltas.
**Guiding principle:** the JWT claim is an OPTIMIZATION, never a hard dependency. Absent/stale claim degrades to `requireRole` (server) + `resolveRedirectByRole` (DB round-trip). `requireRole` + RLS are the correctness floor and are NEVER removed. Fail-safe: absent claim = treat as NON-admin for gating.

## Execution strategy

```yaml
execution_strategy:
  base_branch: dev
  feature_worktree: "trees/role-jwt-routing/"
  branch_naming: "feat/role-jwt-routing"
  parallelism_max: 1          # single worktree: all phases share the auth domain + interdependent tests
  port_base: 3000
  merge_target: dev
  release_target: main
  worktreeinclude: ".worktreeinclude"
```

> Toca auth + migración (critical), así que todo el feature corre en UN worktree aislado `trees/role-jwt-routing/` ramificado desde `dev`, con un commit por task. No van fases en paralelo: comparten el dominio de auth y sus tests dependen unos de otros. PR contra `dev` al final.

## Phases (sequential)

### Phase 1 -- JWT claim hook (foundational, highest risk)
Crea el Custom Access Token Hook que inyecta `app_role` en el JWT. Todo lo demás verifica su happy-path contra esto, por eso va primero.

- **1.1** Migración: función Postgres del hook (`public.custom_access_token_hook(event jsonb)`) que lee `app_role` de `public.profiles WHERE id = (event->>'user_id')::uuid`, y devuelve `event` con `app_role` agregado dentro de `claims` (NUNCA toca el claim reservado `role`). Defensa: si el profile no existe o no tiene rol, devuelve los claims sin tocar (NO falla la emisión del token).
- **1.2** Migración (mismo archivo): GRANTs CRÍTICOS -- `GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin` + `GRANT SELECT ON public.profiles TO supabase_auth_admin` + `REVOKE EXECUTE ... FROM authenticated, anon, public`. Sin esto se brickean TODOS los logins.
- **1.3** Enablear el hook en `supabase/config.toml` (descomentar `[auth.hook.custom_access_token]` línea 357, `uri = "pg-functions://postgres/public/custom_access_token_hook"`).
- **verification:** `pnpm supabase db reset` + login real (password) + decodificar `access_token` (consola: `(await supabase.auth.getClaims()).data.claims.app_role`) y confirmar que `app_role` aparece. Smoke: ningún login rompe.
- **review_tier:** heavy · **files_owned:** `supabase/migrations/**`, `supabase/config.toml`

### Phase 2 -- resolveDestination helper + 3 login paths (the bug fix)
El fix del bug reportado. Centraliza la lógica y arregla el gate `hasExplicitReturn`.

- **2.1** `apps/web/lib/auth/resolve-destination.ts`: `resolveDestination({ role, returnUrl })`. Si `role` (del claim) está presente lo usa; si falta, cae a `resolveRedirectByRole` (round-trip DB actual). Arregla el bug: cuando `returnUrl === DEFAULT_AUTHENTICATED_ROUTE` igual resuelve por rol (no respeta un return-url que es solo el default inyectado por el proxy). Un return-url EXPLÍCITO no-default sí se respeta.
- **2.2** Wire los 3 paths: `components/auth/login-form.tsx` (password), `app/(auth)/callback/route.ts` (OAuth), `app/(auth)/confirm/route.ts` (OTP). Los 3 leen el claim (`getClaims`) y llaman `resolveDestination`.
- **2.3** Tests: actualizar `tests/unit/auth/redirect-by-role.test.ts`, `callback-route.test.ts`; nuevo test de `resolveDestination` (claim presente admin->/admin; claim ausente -> cae a DB y resuelve admin; return-url explícito no-default respetado).
- **verification:** los 3 paths aterrizan admin en `/admin/dashboard`; con claim ausente sigue resolviendo via DB. `pnpm test:ci`.
- **review_tier:** heavy · **files_owned:** `apps/web/lib/auth/resolve-destination.ts`, `apps/web/components/auth/login-form.tsx`, `apps/web/app/(auth)/callback/route.ts`, `apps/web/app/(auth)/confirm/route.ts`, `apps/web/tests/unit/auth/**`

### Phase 3 -- Proxy edge-gate (fail-safe)
El proxy gatea `/admin` en el edge usando el claim, respetando ADR-0032 (JWT-only, sin DB).

- **3.1** `apps/web/lib/supabase/proxy.ts`: leer `app_role` del claim (ya hay `getClaims()` línea 53), bloquear `/admin/*` para no-admins (redirect al default route). FAIL-SAFE: claim ausente/desconocido = tratar como NO-admin. Comentario explícito citando ADR-0129: el edge-gate es fast-path UX, NO la frontera de seguridad.
- **3.2** Confirmar que `requireRole` sigue en `app/(app)/admin/layout.tsx` (NO se quita). Test que valide que el server guard sobrevive aunque el claim esté viejo/ausente.
- **verification:** no-admin a `/admin` rebota en el edge; admin entra; con claim ausente, `requireRole` server-side sigue protegiendo. `pnpm test:ci`.
- **review_tier:** heavy · **files_owned:** `apps/web/lib/supabase/proxy.ts`, `apps/web/tests/unit/auth/route-guards.test.ts`

### Phase 4 -- Staleness fix (realtime -> refreshSession)
Cierra la ventana de staleness usando el realtime que ya existe.

- **4.1** `packages/hooks/src/use-realtime-profile.ts`: al recibir `profile_updated`, comparar el `app_role` nuevo vs el del claim actual (`getClaims`); SOLO si difiere llamar `supabase.auth.refreshSession()`. Guard anti-loop: cambiar un campo no-rol NO dispara refresh.
- **4.2** Test: cambiar avatar/nombre NO dispara `refreshSession`; cambiar `app_role` SÍ.
- **verification:** demote en vivo refresca el token ~1-2s; cambios no-rol no generan refresh-loop. `pnpm test:ci`.
- **review_tier:** medium · **files_owned:** `packages/hooks/src/use-realtime-profile.ts`, `packages/hooks/src/**/*realtime-profile*test*`

### Phase 5 -- Fork/ops hardening + docs sync
Lo que protege a los forks (el gotcha más probable del premortem: hook no enableado en prod).

- **5.1** `docs/fork-guide.md` + `setup-providers`: documentar que `custom_access_token` debe enablearse MANUALMENTE en el dashboard de prod (config.toml solo cubre local).
- **5.2** Smoke check (en el flujo `/smoke-test` / `setup-providers/scripts/smoke.sh`): falla ruidoso si un JWT no trae `app_role`.
- **5.3** Docs: `docs/database/supabase-foundation.md` (nueva fn del hook), `docs/architecture/technical-inventory/db-functions.md` (registrar la fn). CHANGELOG.
- **verification:** smoke falla si el claim falta; docs sincronizadas. `pnpm lint`.
- **review_tier:** medium · **files_owned:** `docs/fork-guide.md`, `docs/database/supabase-foundation.md`, `docs/architecture/technical-inventory/db-functions.md`, `CHANGELOG.md`, `.claude/skills/setup-providers/**`

## Standards (every task)
`review-foundations-axis` (always) + `supabase/session-proxy-pattern`, `supabase/rls-pragmatic`, `database/migration-safety`, `global/backend-layer-selection`, `supabase/realtime-by-default` (Phase 4), `global/security-first`.

## Cross-refs
ADR-0129 (this), ADR-0032 (proxy JWT-only), ADR-0041 (redirect validation), ADR-0047 (portal URLs), ADR-0115 (area-relative nav).
