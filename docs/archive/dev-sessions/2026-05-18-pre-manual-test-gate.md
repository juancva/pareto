# Pre-Manual-Test Gate — 2026-05-18

**Branch:** `dev`
**Scope:** 174 commits since 2026-05-11 (post iter-10 close commits + squashed baseline migration)
**Verdict:** **NO-GO** — 2 security vulnerabilities P0 en la squashed baseline migration.

## Gates summary

| Gate | Status | Notes |
|---|---|---|
| Fase 0: Prereq (supabase/docker) | ✅ | Supabase local healthy en slot 0 |
| Fase 1a: Lint | ✅ | 2/2 workspaces, 0 errores |
| Fase 1b: TypeCheck | ✅ | web + hooks + mobile, 0 errores |
| Fase 1c: Build | ✅ | 15s, 0 errores |
| Fase 2a: Tests | ✅ tras fix | 510 passed, 3 skipped, 0 failed (1 test apuntaba a migración pre-squash; fix en commit `74ef640`) |
| Fase 2b: Migration apply (`supabase:reset`) | ✅ | Squashed baseline aplica limpia |
| Fase 3a: Code review | ✅ APPROVE | 0 critical, 0 should-fix, 3 nits en `scripts/create-project.sh` |
| Fase 3b: Security review | ❌ FAIL | 2 critical en squashed baseline + 1 should-fix realtime policies |
| Fase 4: Smoke test | SKIP | Omitido: las vulnerabilidades no rompen el smoke (la app corre; el problema es que está abierta) |

## Critical findings (BLOCKEAN manual test)

### C1. `create_notification` abierto a anon y authenticated
- **Archivo:** `supabase/migrations/20260518185121_squashed_baseline.sql:607-621` (función), `:4285-4286` (grants)
- **Qué:** Función `SECURITY DEFINER` sin role gate, con `GRANT ALL TO anon, authenticated`. El comentario miente: dice "Service_role only (REVOKE from authenticated)" pero los grants son universales.
- **Exploit:** Cualquier visitante anónimo puede inyectar notificaciones de phishing a cualquier usuario, atribuidas a admins:
  ```
  supabase.rpc('create_notification', { p_user_id: <victim>, p_title: 'Pareto Support', p_body: 'Click https://evil', p_created_by: <admin-uuid> })
  ```
- **Bypass:** Sí (DEFINER salta RLS de tabla `notifications`).
- **Fix (5 min):** Añadir al inicio del body:
  ```sql
  PERFORM public.assert_internal_role(p_allow_direct => false);
  ```
  Y eliminar grants a anon/authenticated (líneas 4285-4286). Patrón ya existe en `bulk_insert_notifications:407-411`; replicar.

### C2. `log_analytics_event` abierto a anon y authenticated, sin validación de tamaño
- **Archivo:** `supabase/migrations/20260518185121_squashed_baseline.sql:1798-1812` (función), `:4529-4530` (grants)
- **Qué:** SECURITY DEFINER, sin role gate, sin enforce de `auth.uid()` sobre `p_user_id`, sin allowlist de `event_name`, sin cap de tamaño en `p_properties`. Bypass de RLS de `analytics_events`.
- **Exploit:**
  1. **Poisoning de analytics:** anónimo atribuye eventos arbitrarios a `user_id` arbitrarios, corrompe funnels/cohortes.
  2. **DoS de storage:** `pg_column_size(p_properties)` sin cap (compárese con `log_event:1888` que tiene cap 64KB). Atacante mete 1MB por fila en loop.
  3. **Primitiva gratis de escritura DB** para cualquier visitante anónimo.
- **Fix (5 min):** Espejar el patrón de `log_event:1862-1896`:
  ```sql
  PERFORM public.assert_internal_role(p_allow_direct => true);
  IF p_event_name IS NULL OR length(p_event_name) > 200 THEN RAISE EXCEPTION '...'; END IF;
  IF pg_column_size(p_properties) > 65536 THEN RAISE EXCEPTION '...'; END IF;
  ```
  Y REVOKE de anon/authenticated. Si analytics necesita aceptar eventos del cliente, debe ir por una Edge Function que valide sesión y reenvíe con service_role.

## Should-fix (P1)

### S1. Faltan políticas SELECT en `realtime.messages` que 5 broadcast triggers asumen existen
- **Archivo:** `supabase/migrations/20260518185121_squashed_baseline.sql:288, 315, 342, 368, 394` (los COMMENT statements citan policies "Admin realtime topics" y "Profile topic owner only")
- **Qué:** Los 5 broadcasts llaman `realtime.send(..., private => true)`. Por la estándar de realtime-broadcast-hardening, `private=true` REQUIERE una policy SELECT en `realtime.messages` para autorizar suscriptores. La squashed baseline tiene 0 policies en `realtime.messages` (verificado con `grep`).
- **Impacto runtime:** dos opciones, ambas malas:
  - Default-deny: usuarios legítimos no reciben eventos realtime (silent UX break que parece "no funciona en prod").
  - Default-allow (si Supabase cambió defaults): topics de admin se filtran a cualquier authenticated.
- **Fix (15 min):** Crear migración forward con las 2 policies. **Verificar primero** la forma exacta en la DB dev viva con `SELECT * FROM pg_policies WHERE schemaname='realtime'` antes de escribirla.

## Nits (no bloquean)

3 nits en `scripts/create-project.sh` (split awk frágil ante cambios de pg_dump, port collision detection solo cubre API port, `git push 2>/dev/null` traga errores reales). Detalle en el report del code-reviewer.

## Findings positivos (lo que SÍ está bien)

- FORCE RLS en las 14 tablas user-data.
- Todas las 58 funciones SECURITY DEFINER tienen `search_path` lockdown.
- Edge functions (storage trio + send-push) PASAN security review: JWT verificado antes de data, allowlists, CORS whitelist, errores genéricos al cliente.
- Mobile AuthGate fix (commit `91cb8b1`) correcto: no hay bypass edge cases.
- Response envelopes (`{data, total, page, ...}`) consistentes en RPCs.

## Recomendación

**Bloquear el manual test hasta que C1, C2, y S1 estén fixados.** Tiempo total estimado: ~25 min. Los 2 P0 son template-shipping bugs en el baseline; cada fork que clones hereda el agujero.

**Estrategia de fix:**
1. No editar el baseline directamente (es el squash SSoT). Crear migración forward `20260518xxxxxx_security_p0_close_open_grants.sql` que:
   - Define el patrón de role gate en `create_notification` y `log_analytics_event`.
   - REVOKE EXECUTE FROM anon, authenticated.
   - Añade las 2 policies en `realtime.messages`.
2. Correr `pnpm supabase:reset` para verificar que aplica.
3. Re-correr `/security-review` para confirmar fix.
4. Considerar si re-squashear el baseline antes de ship (ADR pendiente).

## Notas para el manual test (cuando se desbloquee)

Solo 2 superficies cambiaron runtime esta semana fuera de los iter loops cerrados:
1. **Mobile OAuth callback:** login OAuth en mobile, confirmar que no hay race / flash redirect a `(app)` durante el code exchange.
2. **`send-push` con `type:null`:** enviar notificación con `"type": null` explícito, confirmar 200 + delivery (antes fallaba con 400).

El resto del manual test puede seguir el plan habitual (auth flows, admin, perfil, etc).
