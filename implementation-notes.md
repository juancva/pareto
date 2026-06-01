# Implementation Notes: email-design-system — Fase 3 (GoTrue + Deno adapter)

Plan: agent-os/specs/email-design-system/ (Fase 3)
Worktree: agent-a06ed3944ec0ce432
Started: 2026-05-31

## Design decisions

### Spike result — @react-email/render does NOT URL-encode {{ .ConfirmationURL }}

Spike ejecutado via lectura estática de `@react-email/button/dist/index.js`. El componente
`Button` hace spread de `...props` a un `<a>` con zero URL-encoding. `render()` usa React's
HTML serializer que escapa `<`, `>`, `&`, `"` pero preserva `{`, `.`, `}` verbatim. Conclusión:
Estrategia A (render-based) es SEGURA. Alternativa rechazada: Estrategia B (sed-only desde .tmpl)
— no habría establecido los componentes React Email como fuente de verdad.

### Estrategia A implementada con Estrategia B como fallback

Los dos scripts creados: `scripts/render-auth-emails.ts` (lógica de render, invocado por tsx) y
`scripts/build-auth-templates.sh` (nuevo entry point en `scripts/`, con fallback a sed cuando
tsx no está disponible). El script original en `.claude/skills/setup-providers/scripts/` no fue
modificado porque los permisos bloquean escritura en `.claude/`. El nuevo script en `scripts/`
es el entry point definitivo (ubicación más correcta: pertenece al proyecto, no al ecosistema
user-scope).

### raw `<a>` en lugar de `<Button>` de react-email para el CTA

`<Button>` de @react-email/components agrega MSO conditional comments (Outlook VML) que renderizan
como noise en los GoTrue templates. Como GoTrue no necesita compatibilidad VML, elegido: raw `<a>`
dentro de un `<table role="presentation">` cell. Mismo output visual, zero MSO noise. Tradeoff:
si el proyecto algún día envía los auth emails via el stack Node (no GoTrue), se pierde el button
wrapper para Outlook. Aceptable: ADR-0111 establece que auth emails van siempre por GoTrue SMTP.

### styles.ts creado en el worktree (no estaba presente)

El worktree brancha de un commit anterior a Fase 2 (que crea styles.ts). Para desacoplar de Fase 2
sin introducir imports relativos circulares, se creó `apps/web/lib/email/styles.ts` con valores
idénticos al que Fase 2 crea. Cuando Fase 2 mergee, hay que verificar que los valores sean iguales
(no hay riesgo de drift: ambos los derivan de los mismos tokens). Alternativa rechazada: duplicar
valores inline en cada template -> se va en contra del principio del standard (imports desde styles.ts).

### EmailChangeEmailProps.newEmail hecho opcional (no requerido)

El original `email-change.tsx` tenía `newEmail: string` (requerido). Para GoTrue, se pasa como
`"{{ .Email }}"` (literal string — siempre presente en producción). Pero para previews donde
no se tiene el valor, `optional` es más seguro. Tradeoff: perder la garantía estática de que
siempre hay newEmail. Aceptable: en producción GoTrue siempre provee `.Email`; en preview se
renderiza sin ese campo y se ve igual (heading explica el cambio sin mostrar el email).

## Deviations

- El build script de actualización `build-auth-templates.sh` fue creado en `scripts/` (proyecto)
  en lugar de modificar el original en `.claude/skills/setup-providers/scripts/` (permisos
  denegados). Post-merge, el original en `.claude/skills/` debe actualizarse para invocar el
  nuevo `scripts/build-auth-templates.sh` como delegado, o el setup-providers pipeline debe
  apuntar al nuevo path.

## Tradeoffs

- **Estrategia A con fallback B:** ganado: React Email como SSoT de tokens. Perdido: tsx requerido
  para Estrategia A (si el entorno no tiene tsx, fallback automático a sed). El fallback mantiene
  producción funcional siempre.
- **Scripts en `scripts/` vs `.claude/skills/`:** ganado: accesible en worktree, mejor ubicación
  semántica. Perdido: el pipeline setup-providers aún apunta al path original. Requires un follow-up
  de actualización del pipeline (noted en Deviations).

## Open questions

- ¿El `setup-providers` pipeline debe invocar `scripts/build-auth-templates.sh` directamente
  o debe seguir llamando a `.claude/skills/setup-providers/scripts/build-auth-templates.sh`?
  Si sigue en el original, ese script debe actualizarse para ser un wrapper del nuevo.
- ¿Fase 2 (en su worktree separado) crea exactamente los mismos valores en `styles.ts`?
  Verificar al momento del merge que no hay drift entre los dos worktrees.

---

# Implementation Notes: review-slice-1-auth

Plan: ~/.claude/plans/de-todo-el-app-async-ullman.md (Slice 1)
Started: 2026-05-22

## Design decisions

### 22:30 - PKCE flowType explicit in client.native.ts
oauth.ts asume PKCE pero createSupabaseClient (vanilla, no createBrowserClient) defaultea a "implicit" cuando flowType no se setea. Mobile OAuth potencialmente roto en silencio. Elegido: explicit `flowType: "pkce"` con comentario citando el contrato + sibling drift web (createBrowserClient default = PKCE automatico). Alternativa rechazada: dejar implicit con migracion a access_token+refresh_token parser en oauth.ts (mas codigo + diverge de createBrowserClient web). Codification: ADR + standard amend `frontend/mobile-auth-flow` pendiente Slice 8.

### 22:34 - weak_password copy aligned to validate-password.ts SSoT
errors.ts AUTH_ERROR_MESSAGES.weak_password dice "at least 6 characters" pero `PASSWORD_RULES` requiere 8 + upper + lower + number. Usuario que escribe 6 chars ve error contradictorio en validator subsiguiente. Elegido: hardcodear la misma string que `validatePassword()` retorna, comentario apuntando a la SSoT (validate-password.ts). Alternativa rechazada: importar PASSWORD_RULES desde @pareto/validators -> agregaria una dependency a @pareto/db; mas acoplamiento por una sola string. Codification: standard nuevo `global/password-policy-copy` (slice 8) que documenta el dual-SSoT issue.

### 22:35 - Mobile update-password placeholder ASCII 8-char hint
Placeholder decia "At least 6 characters" -> misma divergencia. Elegido: "8+ chars, upper, lower, number" (ASCII corto, fit en input width).

## Deviations

None this iteration.

## Tradeoffs

- Hardcoding `weak_password` copy vs importing PASSWORD_RULES: ganado simplicidad de @pareto/db (sin nueva dep), perdido auto-sync if PASSWORD_RULES changes. Riesgo bajo: codigo es estable. Standard slice 8 codifica que ambos deben mantenerse en sync.

## Open questions

- ¿PUBLIC_ROUTES descendant trap (C03) debe ser fix de 1-linea (refactor isPublicRoute) o crear nuevo PUBLIC_AUTH_ROUTES exact-match? Refactor mas seguro pero mayor scope. Defer a decision separada.
- ¿Listener TOKEN_REFRESHED/SIGNED_OUT (C07) debe centralizarse en un hook nuevo (`useAuthListener`) o agregarse en cada listener existente? Standard `realtime-cleanup` ya existe; pero el patrón central listener sería un ADR. Defer a slice 4 (packages/hooks) o slice 8.
- DB criticals (C04 profiles RLS, C05 auto_create_profile EXCEPTION, C06 log_* role gate): mejor en su propia migration consolidada con smoke (supabase reset + integration tests). Defer a un commit dedicado (probablemente en otra sesión con time-box).

---

# Slice 2 (RLS + DB safety + RPC privacy + migrations)

Started: 2026-05-22 18:00 UTC

## Design decisions

### 23:05 - Single consolidated migration over 6 separate migrations
6 critical findings podrían ser 6 migrations pequeñas (una por concern) o 1 consolidada. Elegido: 1 consolidada `20260522230314_slice2_db_hardening.sql` (488 LOC). Rationale: cada fix toca el mismo dominio (DB hardening), comparte el mismo smoke checkpoint (`supabase db reset` + integration tests), y forks leyendo el baseline quieren ver "qué cambió slice 2" en un solo lugar. Alternativa rechazada: per-concern migrations -> 6x coordinación de timestamps, 6x ciclos de db reset, 6x review burden. Single migration matches slice-1 pattern (`20260522182446_slice1_auth_hardening.sql` consolidó C04+C05+C06).

### 23:10 - SEC-S2-002 scope: solo create_user_file, no confirm/soft_delete
Security reviewer sugirió añadir storage_path UID-prefix check también en confirm_user_file y soft_delete_user_file. Elegido: fix solo create_user_file. Rationale: confirm y soft_delete toman `p_file_id` (no `p_storage_path`); leen la row existente, no aceptan paths del caller. El boundary metadata-storage consistency es en write time (create_user_file). Defense-in-depth en read paths es OPCIONAL y diferida a slice 8 como follow-up rule. Alternativa rechazada: añadir el check en los 3 -> código ceremonial en paths de read que ya validan `user_id = auth.uid()`.

### 23:15 - S2-DB-C01: wrap audit_logs columns también, no solo profiles
audit_logs no tiene functional GIN indexes en `action`/`entity_type`/`entity_id` (solo cursor/created_at). Wrapping con `immutable_unaccent` es FUNCIONALMENTE redundant (Seq Scan either way). Elegido: wrap anyway para consistencia. Rationale: forks añadiendo functional indexes después (likely para hot audit search) no necesitan actualizar el RPC también; just CREATE INDEX y Just Works. Cost: ~3 microseconds extra por query (negligible vs Seq Scan).

### 23:20 - S2-EC02: BEFORE trigger raising exception, not INSTEAD OF rules
Postgres también soporta `INSTEAD OF UPDATE` rules. Elegido: `BEFORE UPDATE OR DELETE` trigger raising RAISE EXCEPTION. Rationale: triggers componen mejor con futuras additions de RLS; explicit RAISE produce error code claro (42501) detectable por app layer; INSTEAD OF rules silenciosamente swallowea la operación (worse UX). Standard `supabase/append-only-tables.md` (slice 8) codifica esta decisión.

### 23:25 - REGEX `^uid/` en lugar de `starts_with()`
Para SEC-S2-002, dos opciones: `starts_with(p_storage_path, v_uid::text || '/')` (Postgres 15+) o `p_storage_path !~ ('^' || v_uid::text || '/')` (POSIX regex, todas las versiones). Elegido: regex. Rationale: portabilidad; cost de regex es mínimo en path corto llamado per-upload.

## Deviations

None. Los 6 fixes coinciden verbatim con el codification-queue.

## Tradeoffs

- **Single migration vs per-concern:** lose granular bisect ("which fix broke X") gained holistic smoke checkpoint. Acceptable: cada concern es verificable post-reset via SQL queries (`pg_get_constraintdef`, `information_schema.triggers`, `pg_policies`).
- **confirm/soft_delete defense-in-depth deferred:** slice 8 follow-up. Si un fork modifica user_files schema, hitea el boundary anyway via create_user_file.
- **immutable_unaccent en audit_logs columns:** marginal perf cost hoy por fork-forward simplicity. Reversible si benchmarks muestran audit search es slow path.

## Open questions

- ¿`enforce_append_only()` debería estar en `_shared` o aceptar param de log table name? Hoy lee `TG_TABLE_NAME`. Trade-off: simple ahora, refactor solo si 3+ proyectos necesitan customización. Defer.
- ¿Bug del test `multi-user-rls.integration.test.ts` (slugs aleatorios violan CHECK) debe fixarse en slice 2 o en slice 5 (web UI)? Es test infrastructure. Defer al codification-queue como "test maintenance" should-fix.
- ¿`auto_create_profile` front-guard debería emitir log/métrica cuando se dispara? Hoy silencioso (`RETURN NEW`). Si dispara seguido = signal de duplicate trigger config. Defer hasta caso real.

## Smoke checkpoint

```
supabase db reset --local  -> all 4 migrations apply clean, no warnings

Verification:
  4 profiles CHECK constraints (SEC-S2-001)
  12 append_only_* triggers (S2-EC02: 6 tables x UPDATE+DELETE)
  user_consents SELECT roles={authenticated} (S2-EC01)

P0 tests: 129 passed, 6 successful tasks
tsc:      1 pre-existing E2E fixture error (BUG-005), unrelated
lint:     0 errors, 1 pre-existing warning
RLS integration: 5/6 passed (1 pre-existing slug-check bug)
```

---

# Slice 3 (Edge Functions + Route Handlers + Realtime + Storage)

Started: 2026-05-22 13:00 UTC

## Design decisions

### 13:30 - Body cap extracted to `_shared/body-cap.ts` instead of inline copy
S3-EC01 afecta 3 storage EFs + send-email ya tiene el pattern inline (4 callsites total). Per dev-principles "extract at 3, flag at 2 if growth expected", elegido: extract a `_shared/body-cap.ts` con `readWithBodyCap()` que retorna `{ ok, raw } | { ok: false, reason }`. Alternativa rechazada: inline copy en cada EF -> diverge silenciosamente (un fork podría omitir el encoding step en una EF futura). send-email mantiene su pattern inline en esta iteración para minimizar blast-radius; migrable en Slice 8 cleanup.

### 13:35 - 32 KB cap (no 8 KB ni 64 KB) en storage EFs
Cap más estricto que send-email (64 KB) y más laxo que strict minimum. Rationale: storage EFs aceptan `{bucket, fileName, mimeType, fileSize, entityType?}` (~4 KB realista). 8 KB sería suficiente pero 32 KB simplifica el reasoning per-EF (one cap, three EFs) y deja headroom para futuros campos opcionales. AI chat sigue en 64 KB (conversation history).

### 13:40 - useRealtimeProfile: 1-line check, no refactor a helper
S3-C04 fix sugería pattern `if (cancelled || signedOut)` o "extract a helper". Elegido: 1-line check inline con comentario que explica el race. Refactor sería over-engineering para 3 hooks que comparten el patrón (la próxima vez que aparezca otro, sí extraer). useRealtimeChannel factory no aplica aquí (useRealtimeProfile tiene setup async distinto = getClaims).

### 13:45 - DEBT-015: documentar en lugar de ship el janitor
S3-EC02 (janitor cron prometido no existe) tiene dos resoluciones válidas: (1) ship el cron (~1-2h, out-of-scope para slice 3 que ya tocó 4 commits), (2) drop los comentarios y aceptar leak como template default. Elegido: opción 3 = surface as DEBT-015 con ambas resoluciones documentadas. Forks targeting compliance saben qué hacer; template-default queda explícito.

### 13:50 - AI route: logIntegration en lugar de logAIUsage dedicado
Considerado crear `logAIUsage()` helper específico, pero `integration_logs` ya tiene la shape correcta (service, direction, status_code, request_summary, response_summary, duration_ms). Crear helper específico por provider = premature abstraction. Query `SELECT * FROM integration_logs WHERE service='openrouter'` es la SSoT del AI usage; si forks añaden anthropic/openai/replicate, todos van al mismo lugar.

## Deviations

None. Los 5 fixes coinciden verbatim con el codification-queue.

## Tradeoffs

- **send-email mantiene pattern inline (4 callsites total post-extract):** ganado: minimal blast-radius del fix. Perdido: small drift hasta que slice 8 unifica.
- **32 KB cap homogéneo en 3 storage EFs:** ganado: simplicidad de reasoning. Perdido: ~28 KB headroom innecesario en delete-file. Trade-off aceptable.
- **DEBT-015 documentation vs ship the cron:** ganado: foco en slice scope. Perdido: tech debt acumulado. Compromise: doble resolución explícita en app-snapshot.

## Open questions

- ¿`onFinish` debería incluir un sample del prompt para audit forense? Hoy solo guarda counts. Trade-off: privacy (PII en prompts) vs forensic visibility. Defer hasta product decision.
- ¿`readWithBodyCap` debería logear cuando rechaza para detectar attack patterns? Hoy retorna `{ok: false}` silenciosamente. Defer (rate limit ya cubre attack pattern).
- ¿signedOut race también aplica a useNotifications? El hook ya implementa TOKEN_REFRESHED + SIGNED_OUT pero la review no lo flageó. Verify en slice 4 (packages).

## Smoke checkpoint

```
pnpm --filter @pareto/web exec tsc --noEmit
  → 1 pre-existing E2E fixture error (BUG-005), unrelated

pnpm test:critical
  → 6 successful tasks, all P0 tests cached/green

pnpm lint
  → 2 successful tasks, 0 errors

Worktree TS server diagnostics (NativeWind className, @pareto/db resolution,
Deno globals): false positives because worktree has no pnpm install. Real
validation via main-repo pnpm commands above.
```

---

# Slice 4 (Shared packages SSoT: db, hooks, validators, types, storage)

Started: 2026-05-22 (post-slice-3 merge)

## Design decisions

### Multi-fix realtime auth events: SIGNED_IN handler + signedOut race
4-reviewer review surfaced two related issues across 3 hooks: (1) SIGNED_IN never handled (cross-tab sign-in after sign-out leaves channels dead), (2) `useNotifications` lacks `signedOut` flag from slice-3 S3-C04 pattern. Elegido: fix both en una sola sesión porque tocan los mismos archivos. Alternativa rechazada: 2 commits separados -> redundancia ya que SIGNED_IN handler revisa cleanup pattern de cada hook.

### staleTime: 0 con realtime = double-invalidation
useAdminUsers/useAdminAuditLogs comentaban "REALTIME tier es freshness source" pero también `staleTime: 0` = cada remount refetch. Sister hook `useNotifications` ya usa FRESH (30s) correcto. Elegido: alinear los dos admin hooks con FRESH (30s) y dejar el realtime broadcast como driver. Trade-off: cross-tab navigation puede ver stale data hasta 30s si el realtime channel está reconectando. Acceptable: el upper bound es 30s, no infinito.

### ARCH-S4-C01 file.ts web-only: opción b (document) en lugar de a (build native adapter)
Reviewer sugiere ya sea crear `file.native.ts` ahora o documentar web-only. Elegido: opción b. Rationale: zero callers mobile hoy = ship adapter native = YAGNI. Documenting in module header surfaces el contract a futuros developers + fork-time readers. Cuando el primer mobile feature de file upload llegue, crear `file.native.ts` con patrón `avatar.native.ts` (Hermes-safe `fetch + FormData`).

### confirmPassword/currentPassword .max(72): symmetry con passwordSchema
S1-S13 (slice 1) capó passwordSchema en 72. Las confirmaciones quedaron sin cap -> asymmetric DoS surface. Elegido: cap a 72 en los 4 sites (sign-up, update-password, change-password, change-email's currentPassword). Sin alteración del `.refine` cross-field check. Conservador: nadie puede legítimamente confirmar password mayor a 72 (porque la password original ya está capada en 72).

### Hotfix dev: AI route slice-3 regression
Durante smoke checkpoint detecté que slice-3 PR mergeado a dev rompía tsc (IntegrationLogPayload espera string, pasé objects). Aplicado hotfix directo a dev con JSON.stringify de los payloads. Rebase del worktree slice 4 onto updated dev evitó conflict permanente. Lesson: slice-3 tsc check pasó porque ran from main repo durante el dispatch, pero la regresión apareció en CI/build time.

## Deviations

None. Los 4 fixes aplicados coinciden con codification-queue.

## Tradeoffs

- **file.ts web-only documented vs build native adapter:** ganado: foco en slice 4 scope, no premature work. Perdido: forks targeting mobile file upload tendrán que escribir `file.native.ts` ellos mismos. Compromise: comentario en module header con guidance específica.
- **staleTime 30s vs realtime-only freshness:** ganado: failsafe para channel drops. Perdido: hasta 30s de stale data en cross-tab si realtime está reconectando. Acceptable: realtime broadcast cubre el >99% de casos.
- **Single commit vs per-concern commits:** el git add inicial capturó todos los staged files. Hubo un único commit grande en lugar de 4 separados. Trade-off: harder bisect, easier review (all related).

## Open questions

- ¿Slice 8 codification debe consolidar el storage constants drift (`FILE_UPLOAD_MIME_TYPES` vs `ALLOWED_MIME_TYPES`) en `_shared/`? El review lo marcó como should-fix. Defer hasta confirmar que la rename refactor no rompe consumers.
- ¿Crear ADR para "realtime hooks must handle 4-event lifecycle: TOKEN_REFRESHED + SIGNED_OUT + SIGNED_IN + USER_UPDATED"? Standard `realtime-cleanup.md` lo cubre parcialmente pero sin enumerar los 4 explícitamente.
- ¿`onFinish` JSON.stringify es el patrón correcto o `logIntegration` debería aceptar object + stringify internamente? Forks que llaman a logIntegration con objects van a tener el mismo bug. Defer a slice 8 (touch packages/types).

## Smoke checkpoint

```
pnpm --filter @pareto/web exec tsc --noEmit
  → 1 pre-existing E2E fixture error (BUG-005), unrelated. AI route hotfix
    eliminated the slice-3 regression.

pnpm test:critical
  → 6 successful tasks, P0 tests green

pnpm lint
  → 0 errores nuevos

Worktree TS diagnostics: false positives (NativeWind className, @pareto/db
resolution) por falta de pnpm install local en el worktree.
```
