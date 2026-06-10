# Realtime RSC-Boundary: Live Query / Live Refresh (two-primitive system)

## Context

Origen: `/grill-me` 2026-06-09 → handoff `/tmp/handoff-realtime-rsc-boundary.md`. Todas las decisiones de diseño son user-confirmed y finales (NO re-litigar). Spot-check del codebase completado 2026-06-09: todos los hechos del handoff confirmados, con 2 matices:

- `agent-os/standards/supabase/realtime-by-default.md` YA tiene una sección "Server-rendered consumers" (líneas ~128-136): la edición del standard es EXTENDER esa sección a árbol de decisión de dos mecanismos, no crearla de cero.
- `sync-foundations-axis.sh` vive en `~/.claude/scripts/sync-foundations-axis.sh` (no en `scripts/` del repo).

**Problema:** la cobertura realtime termina en la capa de hooks React Query; superficies RSC que consumen las mismas entidades no tienen refresh path. Síntomas: (1) avatar/nombre del sidebar (`nav-user.tsx`) no se actualiza en vivo (layout pasa props estáticas), (2) `/legal/{terms,privacy}` no reflejan ediciones admin en vivo.

**Solución (decidida):** sistema de dos primitivas con nombre formal en `CONTEXT.md`:
- **Mechanism A "Live Query"** (default universal): client component lee el hook canónico; RSC prefetch vía queryOptions factory + HydrationBoundary (ADR-0113). Data mutable NUNCA viaja como prop RSC estática a un client component.
- **Mechanism B "Live Refresh"** (solo superficies RSC-pure/anon): `RealtimeRefreshListener` genérico → `router.refresh()` debounced 1s. Nunca ambos mecanismos en la misma UI.

Branch: `feat/realtime-rsc-boundary` desde `dev`. Un commit por task (`/senior-commit`).

## Hechos verificados clave (file:line)

- `apps/web/app/(app)/layout.tsx:12-30`: `requireActiveUser()` → mapea a `navUser` → props estáticas a `<AppSidebar>` y `<SiteHeader>`.
- `requireActiveUser` (`apps/web/lib/auth/guards.ts:45`): React `cache()`, llama `get_my_profile`, devuelve raw `UserProfile` (snake_case).
- `packages/hooks/src/queries/profile.ts`: exporta `profileQueryOptions`, `toProfile(raw, client)`, `isProfileRaw`; keys en `packages/hooks/src/query-keys/profile.ts` (`profileKeys.mine()`).
- `packages/hooks/src/use-profile.ts:25-26`: `useProfile()` ya incluye realtime (`useRealtimeProfile`, canal `user:{uid}:profile`, evento `profile_updated`).
- `apps/web/components/realtime/app-settings-listener.tsx`: patrón a generalizar (canal `app-settings-updates`, evento `settings_changed`, debounce 1s con comentario de race líneas 35-41, lifecycle TOKEN_REFRESHED/SIGNED_IN rebuild + SIGNED_OUT teardown). Montado en `apps/web/app/layout.tsx`.
- `apps/web/lib/settings/get-public-app-settings.ts`: espejo canónico de caching (`React.cache` + `unstable_cache` + `PUBLIC_APP_SETTINGS_TAG` + `createAnonServerClient`). `app-settings.ts:115` llama `revalidateTag(PUBLIC_APP_SETTINGS_TAG, "default")`.
- `apps/web/app/legal/[slug]/page.tsx:55-56`: cookie-bound `createClient()` + `rpc("get_legal_page")`, sin tag, sin realtime. `apps/web/app/legal/layout.tsx` existe.
- `apps/web/lib/actions/admin/upsert-legal-page.ts`: NO llama `revalidateTag`.
- Migración `20260609120000_magic_link_login_toggle.sql:43-46`: política anon `FOR SELECT TO anon USING (realtime.topic() = 'app-settings-updates')` + SQUASH NOTE (patrón a replicar).
- `20260531011802_post_squash_security_hardening.sql:90-100`: topic `legal-pages-updates` hoy gated por `is_admin()` (solo el editor admin `useLegalPages` lo consume).
- Publicación `supabase_realtime` contiene `notifications` + `user_files`; `user_files` SIN consumidor (loose end).
- Mobile ya consume `useProfile()` (`apps/mobile/src/app/(app)/index.tsx`, `account.tsx`, etc.): paridad OK por construcción, solo verificar.

## Fases y tasks

IDs `{fase}{LETRA}`; un commit por task. Cada fase declara `smoke_checkpoint` + `review_tier`.

### Fase 1: Spec docs (review_tier: none)

- **1A** Crear `agent-os/specs/2026-06-09-HHMM-realtime-rsc-boundary/` (HHMM = hora actual) con `plan.md` (este plan), `shape.md` (decisiones del handoff + qué se descartó), `standards.md` (contenido de `supabase/realtime-by-default`, `realtime-auth-event-lifecycle`, `realtime-cleanup`, `global/data-fetching-strategy`, `global/entity-hook-ssot`, `supabase/client-selection`), `references.md` (app-settings-listener, get-public-app-settings, queries/profile.ts), `plan-status.yml`. Copiar el handoff a la carpeta como `handoff.md`.

### Fase 2: Mechanism A — NavUser Live Query (review_tier: standard)

- **2A** `apps/web/app/(app)/layout.tsx`: crear `QueryClient`, sembrar `queryClient.setQueryData(profileKeys.mine(), toProfile(profile, supabase))` con el raw que YA devuelve `requireActiveUser()` (cero fetch extra; crear el server client en el layout para `toProfile`, que solo lo usa para derivar avatar URL), envolver el árbol en `<HydrationBoundary state={dehydrate(queryClient)}>`. Verificar qué exporta `@repo/hooks` (si `profileKeys`/`toProfile` no están re-exportados en el barrel, exportarlos).
- **2B** `apps/web/components/nav-user.tsx` + `app-sidebar.tsx` + `site-header.tsx`: NavUser consume `useProfile()` (deriva `NavUserBase` + `appRole` del DTO; eliminar props `user`/`appRole` estáticas). SiteHeader renderiza el mismo usuario: mismo tratamiento (su `NavUserBase` también es data mutable como prop estática). `appName` queda como prop (es app-settings, Mechanism B ya cubierto por el listener existente). Manejar `data == null` con el render actual como fallback visual (sin layout shift).
- `smoke_checkpoint`: dos pestañas logueadas; editar nombre/avatar en `/portal/account` pestaña A → sidebar y header de pestaña B se actualizan sin refresh. Sin hydration mismatch en consola (si aparece bajo Suspense streamed: aplicar mounted-gate, memoria 2026-05-31).

### Fase 3: Mechanism B infra — listener genérico (review_tier: standard)

- **3A** Crear `apps/web/components/realtime/realtime-refresh-listener.tsx`: generalización de `AppSettingsRealtimeListener` con props `{ channel, event, debounceMs = 1000 }`. PRESERVAR: comentario del race broadcast-vs-revalidateTag (líneas 35-41 del original), manejo de lifecycle (TOKEN_REFRESHED/SIGNED_IN rebuild, SIGNED_OUT teardown), `routerRef`. Migrar app-settings como primer consumidor: en `apps/web/app/layout.tsx` montar `<RealtimeRefreshListener channel="app-settings-updates" event="settings_changed" />` y eliminar el componente viejo (o dejarlo como thin wrapper deprecado: preferir eliminación, template limpio).
- `smoke_checkpoint`: regresión: cambiar `app_name` en admin settings → navbar marketing en otra pestaña se actualiza en ~1-2s (igual que antes del refactor).

### Fase 4: Legal pages live (review_tier: full, incluye migración + política RLS)

- **4A** Migración `supabase/migrations/<ts>_legal_pages_realtime_anon.sql`: política sobre `realtime.messages` `FOR SELECT TO anon, authenticated USING (realtime.topic() = 'legal-pages-updates')` (las políticas permisivas hacen OR con la admin existente). Incluir SQUASH NOTE (pg_dump --schema=public dropea políticas de realtime; convención de `20260609120000`). Después de commitear: `supabase db reset` (memoria db-reset-after-migration-commit) + smoke de políticas (anon y authenticated no-admin pueden unirse al topic).
- **4B** Crear `apps/web/lib/legal/get-legal-page.ts` espejando `get-public-app-settings.ts`: `LEGAL_PAGES_TAG = "legal-pages"`, `React.cache` + `unstable_cache(fetch, ["legal-page", slug], { tags: [LEGAL_PAGES_TAG], revalidate: 300 })` con `createAnonServerClient()` (regla no-cookies-in-cache-scope; el RPC `get_legal_page` ya es anon-callable: la ruta es pública). Cambiar `apps/web/app/legal/[slug]/page.tsx` a usarlo (mantener `generateStaticParams`, mapper `toLegalPage`, comentario entity-hook-ssot bypass). Añadir `revalidateTag(LEGAL_PAGES_TAG, "default")` a `upsert-legal-page.ts` (espejo de `app-settings.ts:115`).
- **4C** Montar `<RealtimeRefreshListener channel="legal-pages-updates" event="legal_page_changed" />` en `apps/web/app/legal/layout.tsx` (scoped, no root). Evento confirmado en `use-legal-pages.ts:39-42`.
- `smoke_checkpoint`: browser A (admin) edita terms → browser B (anon, sin sesión) en `/legal/terms` ve el cambio sin refresh en ~1-2s. Además fresh-on-load: tras editar, una carga nueva anon muestra contenido nuevo (tag invalidado).

### Fase 5: Enforcement, 4 capas (review_tier: light, docs)

- **5A** Standard `agent-os/standards/supabase/realtime-by-default.md`: extender la sección "Server-rendered consumers" existente a sección "RSC boundary" con árbol de decisión de dos mecanismos + golden rule ("mutable data never travels as static RSC prop into a client component"). Usar convenciones de `/create-agentos-standard` (NUNCA raw-Write un standard), luego `/check-what-needs-updating`.
- **5B** Nueva regla `.claude/rules/realtime-rsc-boundary.md` modelada en `.claude/rules/entity-hook-ssot.md`: trigger = RSC fetcha entidad mutable listada y la pasa como prop a client component sin prefetch+HydrationBoundary ni listener; flag `[realtime-rsc-boundary: should-fix]`.
- **5C** `agent-os/standards/global/review-foundations-axis.md`: sección realtime incluye el RSC boundary. Después: ejecutar `~/.claude/scripts/sync-foundations-axis.sh` (mirrors).
- **5D** `docs/architecture/patterns/canonical-module-patterns.md`: nueva categoría "realtime surface": NavUser = exemplar Live Query, legal pages = exemplar Live Refresh. + `CONTEXT.md` raíz: definir "Live Query" y "Live Refresh" en el ubiquitous language.
- **5E** `/record-decision`: ADR "Realtime RSC boundary: two-primitive system (Live Query / Live Refresh)".

### Fase 6: Census loose ends (review_tier: light)

- **6A** Verificar end-to-end (dos browsers, uno anon) que navbar/footer marketing reflejan cambio de `app_name` con push anon (valida la migración de hoy `20260609120000`).
- **6B** `user_files` en publicación `supabase_realtime` sin consumidor: proponer al usuario (AskUserQuestion en ejecución) documentar intención o retirarla de la publicación; aplicar lo elegido.
- **6C** Verificar paridad mobile: ya consume `useProfile()` (confirmado en 4 archivos de `apps/mobile`); smoke rápido de que el perfil mobile se actualiza (o al menos confirmar wiring por código, anotar en spec).

### Fase 7: Gates pre-merge (review_tier: full)

- **7A** `npx tsc --noEmit && pnpm lint` (0 errores nuevos) + `pnpm test:pr`.
- **7B** `/deslop` + `/full-review-loop` (resolver critical/should-fix).
- **7C** Inventario técnico (`docs/architecture/technical-inventory/`: nuevo listener, nuevo `get-legal-page.ts`, cambio de interfaz NavUser) + `/update-docs`. Merge `feat/realtime-rsc-boundary` → `dev` (directo, autorizado).

## Gotchas obligatorios

- Listener genérico hereda el lifecycle de 4 eventos + race SIGNED_OUT-during-setup (standard `supabase/realtime-auth-event-lifecycle`).
- Mantener debounce 1s diferido (broadcast gana la carrera a `revalidateTag`).
- `queries/<entity>.ts` sin `"use client"` (muro use-client, regla entity-hook-ssot).
- Migración nueva necesita SQUASH NOTE; `db reset` tras commitear.
- Nada de ambos mecanismos en la misma UI.

## Verificación end-to-end

1. `pnpm dev:start`; dos contextos de browser (uno logueado admin, uno anon).
2. Smoke Fase 2: editar perfil → sidebar/header live en la otra pestaña.
3. Smoke Fase 4: editar terms como admin → `/legal/terms` anon se actualiza sin refresh; recarga anon también fresca.
4. Smoke Fase 3/6A: cambiar app_name → marketing navbar live en pestaña anon.
5. Políticas: con psql/SQL editor, confirmar `pg_policies` sobre `realtime.messages` incluye el nuevo topic para anon+authenticated; suscripción anon al canal `legal-pages-updates` recibe broadcast de prueba.
6. `pnpm test:pr` verde; consola sin hydration warnings.

## Qué quedó explícitamente descartado (no proponer de nuevo)

- Listener + `router.refresh()` para NavUser.
- Ambos mecanismos en la misma UI.
- Legal pages solo fresh-on-load (el push live es demo de patrón para forks; justificación CaC-for-forks).
