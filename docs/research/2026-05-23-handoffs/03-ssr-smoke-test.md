# Handoff: SSR Smoke Test (Metadata Validation)

> **Origen:** docs/research/2026-05-23-build-new-reverse-engineering.md hallazgo CP-04
> **Tier:** 2 (DEFER que requiere worktree + tests + verification)
> **Estimacion:** M

## Objetivo

Crear smoke test que valida que paginas Next.js renderizan head tags + body en SSR (HTML raw servido).

## Contexto

Pareto no valida que `export const metadata` en cada pagina realmente llegue al HTML servido por SSR. Un override silencioso, un layout que pisa metadata, o un bug de Next.js puede dejar paginas sin title/og:* sin que ningun test lo detecte. Build-new tiene `test/integration/ssr_smoke_test.rb` que spawna el SSR server, hace POST de render request, y valida que `<title>`, `<meta name="description">`, `og:*` aparecen en el HTML raw.

## Files a crear o editar

- `apps/web/tests/integration/ssr-metadata.test.ts` (nuevo): test que arranca next dev o build + fetch a paginas publicas + parsea HTML y valida head tags
- `agent-os/standards/global/testing-strategy.md` (ya editado en Phase v2 con SSR smoke tier)

## Standards relevantes (ya existentes en Pareto)

- `agent-os/standards/global/testing-strategy.md`
- `agent-os/standards/supabase/response-envelope.md`

## Estrategia

1. Crear worktree desde `dev`: `git worktree add trees/feat-ssr-smoke -b feat/ssr-smoke dev`
2. Decidir herramienta: (a) Playwright con `request` API (mas robusto), (b) `node:fetch` + `cheerio`/`linkedom` parser (mas liviano). Recomendado (b) para velocidad y dependencias minimas
3. Lista de paginas a validar: `/`, `/login`, `/sign-up`, `/forgot-password` (paginas publicas con metadata clave para SEO)
4. Por cada pagina assertear: `<title>` no vacio + length < 60, `<meta name="description">` no vacio + length < 160, `og:title`, `og:description`, `og:image`, `og:url`
5. Decidir tier: marcar como `integration` (no P0) porque arranca next dev y es slow. Agregar a `pnpm test:ci` no a `pnpm test:critical`
6. PR `feat/ssr-smoke` -> `dev`

## Agent recomendado

`test-writer` para escribir tests + `nextjs-specialist` para asegurar que el setup respeta App Router conventions.

## Smoke checkpoint

1. Correr `pnpm test:ci` localmente, verificar que el nuevo test corre y pasa
2. Romper a proposito (borrar metadata de `/login`) y verificar que el test falla con mensaje claro
3. Revertir y confirmar verde

## Risks / decisiones tecnicas pendientes

- Test es slow (arranca Next.js). Decision: marcar como integration tier, no bloquear PR gate
- Decision tecnica: Playwright vs `node:fetch` + parser. Playwright mas robusto pero pesado, fetch mas liviano
- Como manejar paginas que requieren auth? Excluir o usar fixture de sesion
- Que pasa si Next.js dev server no esta corriendo? Test debe spawn-and-teardown propio
- Cache: si Next.js cachea HTML entre tests, podemos validar state desactualizado. Considerar `--no-cache` o reset

## Prompt para el nuevo thread (copy-paste)

```
Objetivo: SSR smoke test que valida metadata en HTML raw de paginas Next.js de Pareto.

Contexto: hoy nada valida que export const metadata realmente llegue al HTML. Risk de SEO drift silencioso.

Files:
- Crear apps/web/tests/integration/ssr-metadata.test.ts
- Standard guia: agent-os/standards/global/testing-strategy.md (ya tiene SSR smoke tier)

Estrategia:
1. Worktree: git worktree add trees/feat-ssr-smoke -b feat/ssr-smoke dev
2. Decidir herramienta: recomendado node:fetch + linkedom (liviano) sobre Playwright (pesado)
3. Paginas a validar: /, /login, /sign-up, /forgot-password
4. Por pagina assertear: title (< 60), description (< 160), og:title, og:description, og:image, og:url
5. Marcar como integration tier (slow, agregar a pnpm test:ci no test:critical)
6. Smoke: borrar metadata de /login a proposito, test debe fallar con mensaje claro

Risks: test slow (arranca next dev), decision herramienta, paginas con auth excluidas o con fixture.

Delegar a test-writer + revision por nextjs-specialist.
```
