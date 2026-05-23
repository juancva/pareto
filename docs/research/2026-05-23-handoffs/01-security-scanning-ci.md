# Handoff: Security Scanning en CI

> **STATUS: SHIPPED 2026-05-23 via PR #52** (commit `cc7cf8e4`). Final implementation differs from the original Trivy + Gitleaks proposal: shipped CodeQL + pnpm audit (the audit gate matches the `dependency-audit-discipline` standard already in use). Plus `.github/dependabot.yml` and `.github/SECURITY.md` as mandatory companions.
>
> This file is preserved as the original research artifact. For the current implementation see `agent-os/standards/global/ci-security-scanning.md` (canonical) and `.github/workflows/security.yml`.
>
> **Origen:** docs/research/2026-05-23-build-new-reverse-engineering.md hallazgo SE-01
> **Tier:** 2 (DEFER que requiere worktree + tests + verification)
> **Estimacion:** M

## Objetivo

Agregar workflow GitHub Actions de security scanning (CodeQL + npm audit) al CI de Pareto web.

## Contexto

Pareto actual `web-ci.yml` corre lint + typecheck + test + build, con cero security scanning. Para un template forkable esto es un gap critico (riesgo reputacional: cualquier fork hereda la falta de proteccion). Build-new (Rails) tiene Brakeman como precedente que escanea SQLi, XSS, Mass Assignment, CSRF. El equivalente en stack JS es CodeQL (GitHub native, gratis para repos publicos) + `npm audit`.

## Files a crear o editar

- `.github/workflows/security.yml` (nuevo): job de CodeQL + job de npm audit
- `.github/workflows/web-ci.yml` (opcional editar): agregar `needs: security` si se quiere bloquear merge sin scan limpio

## Standards relevantes (ya existentes en Pareto)

- `agent-os/standards/global/ci-security-scanning.md` (creado en Phase v2 del analisis)

## Estrategia

1. Crear worktree desde `dev`: `git worktree add trees/feat-security-ci -b feat/security-ci dev`
2. Crear `.github/workflows/security.yml` con dos jobs: `codeql` (usa `github/codeql-action/init@v3` con language `javascript-typescript`) y `audit` (corre `pnpm audit --audit-level=high`)
3. Definir triggers: `pull_request` (no `pull_request_target` para evitar token leak desde forks) + `push` a `dev`/`main` + `schedule` weekly
4. Push branch y verificar en Actions tab que ambos jobs corren green
5. Iterar sobre falsos positivos de CodeQL (puede requerir `.github/codeql/codeql-config.yml` para exclude paths)
6. PR `feat/security-ci` -> `dev`

## Agent recomendado

Manual o `nextjs-specialist`. GitHub Actions no tiene agent dedicado, no aplica `gcp-specialist` (no es GCP).

## Smoke checkpoint

Push branch a remote, abrir PR test, verificar en Actions tab que jobs `codeql` y `audit` aparecen y completan. Criterio de aceptacion: ambos jobs corren y reportan resultados (clean o con findings documentados).

## Risks / decisiones tecnicas pendientes

- Workflow files no se testean local; requiere push real para validar
- Decision: `pull_request` (no ejecuta en PRs de forks, mas seguro) vs `pull_request_target` (ejecuta pero da acceso a secrets, risk de token leak). Recomendado: `pull_request` para forks publicos
- Decision: `--audit-level=high` (estricto) vs `moderate` (mas permisivo). Empezar con `high` y subir si hay ruido
- Si CodeQL detecta muchos falsos positivos, agregar `codeql-config.yml` con `paths-ignore` para `apps/web/.next/`, `node_modules/`

## Prompt para el nuevo thread (copy-paste)

```
Objetivo: agregar security scanning a CI de Pareto (CodeQL + npm audit).

Contexto: web-ci.yml actual no tiene security scanning. Gap critico para template forkable.

Files:
- Crear .github/workflows/security.yml con jobs codeql y audit
- Standard guia: agent-os/standards/global/ci-security-scanning.md

Estrategia:
1. Worktree: git worktree add trees/feat-security-ci -b feat/security-ci dev
2. Workflow con triggers pull_request + push a dev/main + schedule weekly
3. CodeQL action v3 (language javascript-typescript), pnpm audit con --audit-level=high
4. Push branch, abrir PR test, verificar jobs corren en Actions tab
5. Iterar falsos positivos si aparecen

Smoke checkpoint: ambos jobs (codeql, audit) corren green o reportan findings documentados.

Risks: usar pull_request (no pull_request_target) para evitar leak en forks. Empezar con --audit-level=high.

NO commitees a dev sin verificar que CI corre clean primero.
```
