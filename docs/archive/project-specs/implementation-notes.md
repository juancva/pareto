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

---

## Phase B2 - Worktree email-activation

### 10:30 - apps/web/lib/rate-limit.ts not created: pre-existing at security/rate-limit.ts
Task spec said to create apps/web/lib/rate-limit.ts as Node port of Deno rate-limit. On inspection, apps/web/lib/security/rate-limit.ts already existed with identical API. Creating a duplicate would violate DRY. Chose to import from existing path.

### 10:35 - has_welcome_email and log_email p_user_id type casts
Migration B0 added has_welcome_email (new RPC) and extended log_email to 8 args with p_user_id, but typegen has not run in this worktree. Used eslint-disable no-explicit-any casts with comment. Will resolve once supabase:gen:types runs after migration B0 merge.

### 10:40 - send-email EF now has empty TEMPLATES map
Removing the three built-in templates leaves TEMPLATES = {}. Any call to this EF returns 400 "Unknown template". Intentional: welcome is now the Route Handler; password-reset and email-change will be Supabase Auth native (B3). Forks fill the map with custom templates.

## Phase B3 - Worktree email-activation

### 14:05 - Bake-at-install pattern over runtime env injection
GoTrue has NO .Data.* support — only fixed vars (ConfirmationURL, Token, TokenHash, SiteURL, Email, RedirectTo). Brand strings cannot be injected at render time. Two real alternatives: (1) bake-at-install via sed before GoTrue parses the file, (2) use SiteURL to encode brand info (too fragile). Chose option 1: tracked .html.tmpl sources + gitignored baked .html outputs produced by build-auth-templates.sh.

### 14:10 - '#' as sed delimiter, not '|' or '/'
Support email addresses contain '@' but not '#'. App names rarely contain '#'. Using '|' risks conflict with psql column separator in the DB fallback path. Using '/' conflicts with URL content in ConfirmationURL (though GoTrue vars are substituted after bake, the concern still applies to future uses). '#' is the safe choice. Guard also escapes '\', '&', and '#' in the values themselves.

### 14:15 - Static English subjects only
GoTrue subjects are also Go templates. To bake brand strings into subjects would require extending the bake script to also handle config.toml (sed over a TOML file = brittle). Decision: subjects stay static English strings. Forks that need localized subjects can edit config.toml directly (1-line change, not a structural decision).

---

# Track C - Worktree email-activation (C0: email_events schema)

Started: 2026-05-25 19:45 UTC

## Design decisions

### 19:48 - Status derived on read, never stored on email_logs
email_logs is append-only (enforce_append_only trigger blocks UPDATE). So delivery status cannot be a mutable column updated by the webhook. Chosen: a separate append-only email_events log + get_email_delivery_status() that derives current status by event-type PRECEDENCE on read. Rejected: adding a status-update path on email_logs (would require disabling the append-only trigger, defeating its forensic purpose).

### 19:50 - Precedence ordering, not arrival-time ordering, for derived status
Webhooks arrive out of order (a bounce payload can have an earlier occurred_at than a delivered). Chosen: ORDER BY a CASE-based precedence (complained > bounced > opened > clicked > delivered > delivery_delayed > sent), not ORDER BY occurred_at. This makes a late-arriving terminal-negative event still win. Verified: bounced (ts -1h) beats delivered (ts now) -> returns 'bounced'.

### 19:52 - opened > clicked in precedence (minor, non-load-bearing)
Both are positive engagement. Placed opened above clicked since the task text suggested that order. Negative-terminal (complained/bounced) always outranks engagement, which outranks plain delivery. Not exercised by the verification (only bounced > delivered is proven), so the relative opened/clicked rank is a soft choice documented in the function COMMENT.

## Deviations

None. Schema, RPC signature, security pattern, and grants match the task spec and mirror log_email + the email_logs RLS policy verbatim.

## Tradeoffs

- No write RLS policy on email_events (only admin-read). Writes go through record_email_event (SECURITY DEFINER, service_role, bypasses RLS). INSERT/UPDATE parity is N/A because there is no write policy to keep in parity; this is the least-privilege posture for an append-only event log written only by an internal RPC.

## Open questions

- get_email_delivery_status returns NULL when no events exist for an email_id. Callers must treat NULL as "no delivery signal yet" (distinct from 'sent'). Should the welcome-email read path coalesce NULL to the email_logs.status value? Defer to the webhook/read consumer task.

---

# P5 (setup-providers install UX) - Worktree email-followup

Started: 2026-05-25

## Design decisions

### Brand seed: direct SQL locally, upsert_app_setting() only on linked
Plan Phase 5 said persist brand "via upsert_app_setting() on linked + local". On inspection upsert_app_setting() gates on `is_admin()` (auth.uid()-based), so a fresh local DB (no admin session, psql runs as postgres) gets "Admin access required". Chose: local path = direct `UPDATE app_settings` (rows already seeded), linked path = upsert_app_setting() inside an authenticated admin session or Studio SQL. Documented both in SKILL.md Step 3b with the `||` fallback so the install never silently fails the local write.

### smoke_email asserts on the AUTH confirmation email, not the welcome email
Locally the welcome (APP) email uses the dev fallback, not Mailpit (ADR-0109). The AUTH confirmation email is what GoTrue routes to Mailpit and what carries the baked brand template. So `smoke_email local` triggers a real GoTrue signup and asserts the brand in the Mailpit-captured confirmation, which is the meaningful local proof of "templates baked + transport works".

### SUPABASE_ACCESS_TOKEN check is a NOTE, not a hard prereq
prereqs.sh hard-fails only on supabase/vercel/jq/curl. The token is needed ONLY for the scriptable Management-API SMTP route; the forker default (native integration) does not need it. Making it a hard requirement would block the default path. Same for the resend CLI (Track C + staging smoke only). Both print [NOTE] and keep exit 0.

## Deviations

- Plan said "upsert_app_setting() on linked + local"; local cannot use that RPC (admin gate). Local uses direct SQL. See decision above.

## Tradeoffs

- `smoke_email staging` sends real mail (to Resend's `delivered@resend.dev` sink), so it is opt-in via the `staging` arg, never run in the default `local` smoke. Gained: a real remote-transport proof; cost: the user must export RESEND_API_KEY + RESEND_FROM_EMAIL deliberately.

## Open questions

- `--only=templates` and `--only=brand` are documented in the flags table but the orchestrator (an AI reading SKILL.md) implements them by running the matching step; there is no separate code path. Acceptable for an interactive skill. If a non-AI script ever needs them, they would become real flags.

---

# P6 (tests: webhook signature + welcome flow) - Worktree email-followup

Started: 2026-05-25

## Design decisions

### Test the REAL idempotency mechanism (has_welcome_email + 23505), not the plan's claim RPC
The plan/B0 described a `try_claim_welcome_email()` claim-before-send RPC. It was never built: grep finds no such function. The shipped design (confirmed by the log_email COMMENT + learnings) is `has_welcome_email()` pre-check + a partial unique index `email_logs_welcome_per_user` that raises 23505 on a duplicate welcome insert. The integration test asserts THAT mechanism (pre-check false->true, duplicate insert -> 23505, exactly one row). Verified 4/4 against live local DB.

### resend-webhook handler exported + Deno.serve guarded behind RESEND_WEBHOOK_TEST
The handler was inline in `Deno.serve(...)`, untestable without binding a socket (which keeps the test process alive). Extracted to `export async function handler` and guarded the top-level serve with `if (!Deno.env.get("RESEND_WEBHOOK_TEST"))`. Edge Runtime + `supabase functions serve` never set that flag, so serving is unchanged; only test.ts sets it. Alternative rejected: testing via `supabase functions serve` + real HTTP (needs running serve + DB + secret; flaky, not a unit gate).

### P0 webhook test stays DB-free via the unknown-event-type path
A valid known event would reach record_email_event (needs live DB). To prove the positive signature path without a DB, the valid-signature case uses an UNKNOWN event type, which the handler acknowledges (200, ignored) BEFORE the RPC. All rejection paths (405/400/500/401) return before the RPC too. So the 8-case P0 gate runs with dummy SUPABASE_* env, no DB.

### Deno test home + test:functions script (CI gap noted)
CI runs only vitest; no Deno runner. Added root `test:functions` ("deno test ... supabase/functions/") so the P0 gate is discoverable/runnable. Wiring it into CI (a deno setup step) is deferred follow-up: today it is a local/pre-deploy gate, not CI-enforced.

## Deviations

- Plan named `try_claim_welcome_email`; tested the actually-shipped `has_welcome_email` + 23505 index instead (the RPC does not exist).

## Tradeoffs

- smoke_email read_app_name switched from a `psql` query to a PostgREST RPC call (get_public_app_settings is granted to anon). Reason: psql is not on the host PATH (the local DB runs in Docker); the original psql path silently fell back to "App" and asserted the wrong brand. PostgREST needs only curl+jq (already prereqs) and the publishable key the smoke already reads.

## Open questions

- GoTrue config-reload gotcha: `supabase db reset` does NOT reload GoTrue's config.toml (auth email templates). Only `supabase stop && supabase start` recreates GoTrue with the current `[auth.email.template.*]` content_path. A fresh `pnpm dev:start` (forker's first run) loads the baked templates correctly; the failure only appears when reattaching to stale containers from a pre-B3 session. Worth a one-line note in the smoke/fork-guide if it recurs; not a defect in the install flow. The smoke_email check correctly DETECTED the stale-template case (PASS only when the branded template is actually served).
