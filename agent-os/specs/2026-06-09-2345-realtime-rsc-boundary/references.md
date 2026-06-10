# References: archivos espejo y patrones a seguir

> Verificados en spot-check 2026-06-09 (commit base `6efe8891`, branch desde `dev`).

## Patrón a generalizar (Fase 3)

- `apps/web/components/realtime/app-settings-listener.tsx`: listener broadcast → `router.refresh()` debounced 1s. PRESERVAR: comentario del race broadcast-vs-revalidateTag (líneas ~35-41), lifecycle TOKEN_REFRESHED/SIGNED_IN rebuild + SIGNED_OUT teardown, `routerRef`. Montado en `apps/web/app/layout.tsx`.

## Espejo de caching para legal (Fase 4B)

- `apps/web/lib/settings/get-public-app-settings.ts`: `React.cache` + `unstable_cache` + `PUBLIC_APP_SETTINGS_TAG` + `createAnonServerClient()`.
- `apps/web/lib/actions/app-settings.ts:115`: `revalidateTag(PUBLIC_APP_SETTINGS_TAG, "default")` (espejo para `upsert-legal-page.ts`).

## Live Query seeds (Fase 2)

- `packages/hooks/src/queries/profile.ts`: exporta `profileQueryOptions`, `toProfile(raw, client)`, `isProfileRaw`. Keys: `packages/hooks/src/query-keys/profile.ts` (`profileKeys.mine()`).
- `apps/web/lib/auth/guards.ts:45` (`requireActiveUser`): React `cache()`, RPC `get_my_profile`, devuelve raw snake_case → input directo de `toProfile`.
- `packages/hooks/src/use-profile.ts:25-26`: `useProfile()` ya incluye realtime (`useRealtimeProfile`, canal `user:{uid}:profile`, evento `profile_updated`).
- `apps/web/app/(app)/layout.tsx:12-30`: punto de siembra (hoy pasa props estáticas a `<AppSidebar>` y `<SiteHeader>`).

## Migración espejo (Fase 4A)

- `supabase/migrations/20260609120000_magic_link_login_toggle.sql:43-46`: política anon `FOR SELECT TO anon USING (realtime.topic() = 'app-settings-updates')` + SQUASH NOTE (pg_dump --schema=public dropea políticas de realtime.messages).
- `supabase/migrations/20260531011802_post_squash_security_hardening.sql:90-100`: topic `legal-pages-updates` hoy gated por `is_admin()`.
- Evento broadcast confirmado: `use-legal-pages.ts:39-42` (`legal_page_changed`).

## Loose ends (Fase 6)

- Publicación `supabase_realtime`: contiene `notifications` + `user_files`; `user_files` SIN consumidor.
- Mobile: `useProfile()` consumido en `apps/mobile/src/app/(app)/index.tsx`, `account.tsx`, etc. (paridad por construcción).
