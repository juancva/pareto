# Handoff: Playwright System Tests en CI

> **Origen:** docs/research/2026-05-23-build-new-reverse-engineering.md hallazgo CI-02
> **Tier:** 2 (DEFER que requiere worktree + tests + verification)
> **Estimacion:** M
> **Status:** DEFERRED (pending testsprite review)

## Status note (2026-05-23)

**Re-confirmado 2026-05-23 (segunda sesion):** intento de ejecutar el plan original "2 tests minimos + workflow" pausado. Usuario reconfirma DEFER hasta tener resultados de TestSprite. NO crear worktree `feat/build-new-playwright-ci`, NO escribir specs ad-hoc, NO crear `.github/workflows/e2e.yml` todavia. Proximo paso cuando se retome: `/testsprite prd` en sesion nueva, correr TestSprite externamente, luego `/testsprite absorb` + workflow CI completo de una sola pasada.

Decidido posponer la implementacion mecanica de los 2 tests minimos (login + navegacion) descritos abajo. En lugar de escribir specs Playwright ad-hoc, primero correr `/testsprite` sobre el template para que genere los specs definitivos cubriendo TODOS los flows del template (no solo login + sidebar): auth completo (login, sign-up, forgot-password, update-password, callback, confirm), portal/dashboard, account, admin/users, admin/audit-logs, admin/settings, plus cualquier flow nuevo que ya este shipped al momento de revisar.

Rationale: la version "2 tests minimos" del handoff original es lo que prescribe build-new pero no aprovecha que Pareto ya tiene mas surface E2E candidata. Es mas eficiente generar todos los specs de una vez via testsprite y curar lo que valga, que escribir manualmente 2 y ampliar despues.

Workflow propuesto cuando se retome:
1. `/testsprite` sobre `apps/web/app/` con scope = todos los flows shippeables.
2. Curar los specs generados (eliminar duplicados, ajustar fixtures, decidir cuales son flake-prone).
3. Implementar el job CI segun la estrategia original de este handoff (instalar chromium, build Next, server en background, upload artifacts on failure).
4. Decidir politica de cobertura: tag `@critical` para los que blocking-gate, resto opt-in.

Cuando esto se retome, refrescar primero `agent-os/standards/global/testing-strategy.md` para que mencione el tier system-test y la decision testsprite-first.

## Objetivo

Agregar job de Playwright system tests (Chrome headless) con upload de screenshot artifacts on failure al CI de Pareto.

## Contexto

Pareto solo tiene vitest unit tests en CI. Cero E2E. Si un cambio rompe el flow de login, lo detectamos en QA manual (slow) o en produccion (peor). Build-new tiene job `test_system` con `browser-actions/setup-chrome` que corre tests E2E y captura `tmp/screenshots` como artifact cuando fallan. Playwright es el equivalente standard JS y ya tiene action oficial de GitHub.

## Files a crear o editar

- `.github/workflows/e2e.yml` (nuevo) o agregar job `e2e` a `.github/workflows/web-ci.yml`
- `apps/web/playwright.config.ts` (nuevo si no existe)
- `apps/web/tests/e2e/login.spec.ts` (nuevo): test minimo de login flow
- `apps/web/tests/e2e/navigation.spec.ts` (nuevo): test minimo de navegacion principal
- `apps/web/package.json` (editar): agregar `@playwright/test` devDep + script `test:e2e`

## Standards relevantes (ya existentes en Pareto)

- `agent-os/standards/global/testing-strategy.md` (editado en Phase v2)
- `agent-os/standards/global/ci-security-scanning.md` (template de workflow)

## Estrategia

1. Crear worktree desde `dev`: `git worktree add trees/feat-e2e-ci -b feat/e2e-ci dev`
2. Instalar Playwright: `pnpm --filter @pareto/web add -D @playwright/test`, luego `pnpm --filter @pareto/web exec playwright install --with-deps chromium`
3. Crear `playwright.config.ts` con `baseURL: 'http://localhost:3000'`, reporter `html`, screenshot `only-on-failure`, trace `retain-on-failure`
4. Escribir 2 tests E2E criticos: (a) login flow (page navigates, fills form, redirects to portal), (b) navegacion principal (sidebar links navegan correcto)
5. Decidir setup de Supabase para E2E: (a) usar Supabase local, (b) usar test project en cloud. Recomendado local con fixture user
6. Crear workflow job que: setup pnpm, install deps, install chromium, build Next.js, start server in background, run `pnpm test:e2e`, upload `playwright-report/` y screenshots on failure
7. PR `feat/e2e-ci` -> `dev`

## Agent recomendado

`test-writer` para tests + `nextjs-specialist` para workflow setup + revision por `security-reviewer` (Playwright en CI puede leak credentials si mal configurado).

## Smoke checkpoint

1. Local: `pnpm --filter @pareto/web test:e2e` corre y pasa los 2 tests
2. Romper a proposito (cambiar selector de email en login): test falla, screenshot generado
3. Revertir
4. Push branch, abrir PR test, verificar que job E2E corre en Actions tab
5. Forzar fallo en CI: verificar que artifacts (screenshots + HTML report) se suben

## Risks / decisiones tecnicas pendientes

- Decision: Supabase local en CI (lento setup, ~2 min) vs cloud test project (necesita secrets). Empezar con local
- Decision: workflow separado vs job en `web-ci.yml`. Recomendado separado (`e2e.yml`) para que un fallo E2E no bloquee otros checks
- Risk: tests E2E son flaky si selectores no son robustos. Usar `data-testid` en componentes criticos
- Risk: en CI tarda 5-10 min total (install chromium + build + test). Considerar `pull_request` solo en paths que tocan UI o agregar `paths-ignore: ['docs/**', '*.md']`
- Decision: credenciales fixture (usuario test seeded en Supabase local) vs Supabase Auth API mock. Usar fixture seeded
- Auth fixture: documentar como crearlo (script de seed) para que workflow lo invoque pre-tests

## Prompt para el nuevo thread (copy-paste)

```
Objetivo: Playwright E2E tests en CI de Pareto con screenshot artifacts on failure.

Contexto: hoy solo vitest unit. Cero E2E. Rompemos login flow y no nos enteramos hasta QA manual.

Files:
- Crear .github/workflows/e2e.yml (separado de web-ci.yml)
- Crear apps/web/playwright.config.ts
- Crear apps/web/tests/e2e/login.spec.ts + navigation.spec.ts
- Editar apps/web/package.json: agregar @playwright/test devDep + script test:e2e
- Standard guia: agent-os/standards/global/testing-strategy.md

Estrategia:
1. Worktree: git worktree add trees/feat-e2e-ci -b feat/e2e-ci dev
2. Instalar Playwright + chromium
3. playwright.config.ts: baseURL localhost:3000, screenshot only-on-failure, trace retain-on-failure
4. 2 tests minimos: login flow, navegacion principal sidebar
5. Supabase local para E2E con fixture user seeded
6. Workflow: setup pnpm, install, install chromium, build, start server background, test:e2e, upload report + screenshots on failure
7. Smoke local: test pasa. Romper selector: test falla con screenshot.

Risks: Supabase local lento en CI (2min setup), flaky selectores (usar data-testid), tiempo total 5-10 min.

Delegar a test-writer + nextjs-specialist para workflow. Revision por security-reviewer.
```
