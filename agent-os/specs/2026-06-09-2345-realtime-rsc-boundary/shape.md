# Shape: Realtime RSC-Boundary (Live Query / Live Refresh)

> Decisiones de diseño user-confirmed (sesión /grill-me 2026-06-09). Finales: NO re-litigar.
> Fuente completa: `handoff.md` (misma carpeta). Plan ejecutable: `plan.md`.

## Problema

La cobertura realtime termina en la capa de hooks React Query. Superficies RSC que consumen las mismas entidades no tienen refresh path:

1. Sidebar avatar/nombre (`nav-user.tsx`): el layout pasa props estáticas desde `requireActiveUser()`; `useProfile()` ya tiene realtime pero NavUser no lo consume.
2. `/legal/{terms,privacy}`: RSC puro sin tag de cache ni realtime; el topic `legal-pages-updates` existe pero solo el editor admin lo consume.

## Decisión: sistema de dos primitivas (nombres formales en CONTEXT.md)

| | Mechanism A: "Live Query" | Mechanism B: "Live Refresh" |
|---|---|---|
| Cuándo | Default universal | Solo superficies RSC-pure/anon |
| Cómo | Client component lee el hook canónico; RSC prefetch vía queryOptions factory + HydrationBoundary (ADR-0113) | `RealtimeRefreshListener` genérico → `router.refresh()` debounced 1s |
| Golden rule | Data mutable NUNCA viaja como prop RSC estática a un client component | Nunca ambos mecanismos en la misma UI |

- **NavUser = Mechanism A**: consume `useProfile()`; el layout siembra el cache con el raw que `requireActiveUser()` ya trae (cero fetch extra).
- **Legal pages = Mechanism B + caching**: anon server client + `unstable_cache` con tag + `revalidateTag` en upsert + listener scoped en legal layout + migración de política anon/authenticated para el topic.
- **Enforcement en 4 capas** (todas, elegidas por el usuario): standard `realtime-by-default` (sección RSC boundary), regla edit-time `.claude/rules/realtime-rsc-boundary.md`, `review-foundations-axis` + sync mirrors, `canonical-module-patterns.md` + CONTEXT.md.
- **Scope = census completo**: smoke app_name anon push (migración 20260609120000), decidir `user_files` en publicación (preguntar al usuario), verificar paridad mobile.

## Qué se descartó explícitamente (no re-proponer)

- Listener + `router.refresh()` para NavUser (más lento, re-ejecuta todo el árbol RSC, ignora el hook existente).
- Ambos mecanismos en la misma UI (redundante, doble costo).
- Legal pages solo fresh-on-load (el push live es demo del patrón para forks; justificación CaC-for-forks).
