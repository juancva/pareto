# Handoff: Semantic HTML Base Styling

> **Origen:** docs/research/2026-05-23-build-new-reverse-engineering.md hallazgo DS-01
> **Tier:** 2 (DEFER que requiere worktree + tests + verification)
> **Estimacion:** M

## Objetivo

Agregar `@layer base` styles para h1-h6, p, a, label en `globals.css` para reducir className noise.

## Contexto

Pareto `globals.css` solo tiene resets. Cada uso de `<h1>` requiere escribir `className="text-2xl font-bold"`. En paginas content-heavy esto multiplica el ruido y aumenta el risk de inconsistencia tipografica entre paginas. Build-new tiene styles automaticos en `app/frontend/styles/design-system.css` (h1 recibe font-size/color/family por default). Reduce DRY violation y centraliza decisiones de design system.

## Files a crear o editar

- `apps/web/app/globals.css` (editar): agregar `@layer base { h1 { ... } h2 { ... } ... }` con escala tipografica
- Opcional: `packages/config/tailwind/tokens.ts` (editar): si la escala tipografica vive ahi como SSoT, referenciar via CSS vars

## Standards relevantes (ya existentes en Pareto)

- `agent-os/standards/frontend/semantic-html-base-styling.md` (creado en Phase v2)
- `agent-os/standards/frontend/spacing-scale.md`
- `agent-os/standards/frontend/design-first-workflow.md`

## Estrategia

1. Crear worktree desde `dev`: `git worktree add trees/feat-semantic-base -b feat/semantic-base dev`
2. Definir escala tipografica final (consultar standard creado en Phase v2). Ejemplo: h1 = `text-4xl font-bold tracking-tight`, h2 = `text-3xl font-semibold`, h3 = `text-2xl font-semibold`, h4 = `text-xl font-medium`, h5/h6 = `text-lg/text-base font-medium`
3. Agregar a `globals.css` dentro de `@layer base { h1 { @apply text-4xl font-bold tracking-tight; } ... }`
4. Tambien para `p` (line-height + margin-bottom default), `a` (color + hover), `label` (font-weight + display block)
5. Capturar screenshots de 5 paginas representativas ANTES del cambio (baseline): `/`, `/login`, `/portal/dashboard`, `/admin/users`, `/admin/audit-logs`
6. Aplicar cambio
7. Visual QA loop: comparar screenshots, detectar regresiones de hierarchy
8. Iterar hasta que las 5 paginas se vean bien o mejor
9. PR `feat/semantic-base` -> `dev`

## Agent recomendado

`ui-builder` para implementar + `frontend-reviewer` para visual regression check + `/visual-qa-loop` para iteracion automatica.

## Smoke checkpoint

1. Correr `pnpm dev`
2. Navegar a las 5 paginas baseline: `/`, `/login`, `/portal/dashboard`, `/admin/users`, `/admin/audit-logs`
3. Comparar visualmente con screenshots pre-cambio
4. Criterio de aceptacion: ninguna pagina pierde hierarchy visual; algunas mejoran consistency

## Risks / decisiones tecnicas pendientes

- Risk alto: afecta TODA la UI. Cambios en h1-h6 pueden romper hierarchy visual existente donde Tailwind utilities lo sobreescribian
- Decision: que pasa con paginas que YA tienen `<h1 className="text-3xl">`? El utility gana (specificity), entonces no rompe nada existente, solo aplica donde no hay override
- Risk: marketing pages pueden necesitar tipografia distinta (mas grande, mas visual) que admin pages. Considerar `@layer base` minimal + variants por contexto
- Decision: usar CSS vars vs `@apply`. `@apply` es mas legible pero `@theme` v4 prefiere CSS vars
- Si una pagina rompe, decidir si ajustar el base style o agregar override en la pagina

## Prompt para el nuevo thread (copy-paste)

```
Objetivo: agregar @layer base styles para h1-h6/p/a/label en Pareto globals.css para reducir className noise.

Contexto: hoy <h1> sin className queda con estilo navegador default. Cada uso requiere className="text-2xl font-bold". DRY violation + risk de inconsistencia.

Files:
- Editar apps/web/app/globals.css
- Standard guia: agent-os/standards/frontend/semantic-html-base-styling.md

Estrategia:
1. Worktree: git worktree add trees/feat-semantic-base -b feat/semantic-base dev
2. Definir escala: h1=text-4xl font-bold, h2=text-3xl semibold, h3=text-2xl semibold, h4=text-xl medium, h5/h6=text-lg/base
3. Agregar en @layer base { h1 { @apply ... } ... } + p (line-height + margin) + a (color + hover) + label (font-weight + block)
4. Screenshots baseline de 5 paginas: /, /login, /portal/dashboard, /admin/users, /admin/audit-logs
5. Aplicar cambio, comparar, iterar hasta que ninguna pagina pierda hierarchy

Smoke: visual QA en 5 paginas, ninguna rompe.

Risks: afecta TODA la UI. Marketing puede necesitar tipografia distinta que admin. Utilities con className ganan por specificity (no rompe overrides existentes).

Delegar a ui-builder + /visual-qa-loop + revision por frontend-reviewer.
```
