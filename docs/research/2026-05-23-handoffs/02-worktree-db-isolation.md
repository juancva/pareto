# Handoff: Per-Worktree Supabase DB Isolation

> **Origen:** docs/research/2026-05-23-build-new-reverse-engineering.md hallazgo CP-01
> **Tier:** 2 (DEFER que requiere worktree + tests + verification)
> **Estimacion:** M

## Objetivo

Configurar Supabase project per worktree para evitar schema contention en desarrollo paralelo.

## Contexto

Pareto multi-worktree comparte el slot 0 de Supabase local (puertos 54321/54322). Cuando un agente corre una migration en worktree A mientras agente B esta leyendo, hay race conditions y schema contention. Build-new resuelve esto auto-sufijando el DB name por path del worktree en `config/database.yml`. Equivalente en Pareto: detectar path del worktree y asignar slot o project ref distinto via env var override.

## Files a crear o editar

- `scripts/dev-start.sh` (editar): logic para detectar path del worktree (basename de `git rev-parse --show-toplevel`) y asignar slot/`SUPABASE_PROJECT_REF` distinto
- `docs/decisions/0100-per-worktree-supabase-isolation.md` (nuevo ADR): documentar approach elegido y trade-offs
- `.env.worktree.template` (opcional): template para override por worktree

## Standards relevantes (ya existentes en Pareto)

- `agent-os/standards/supabase/worktree-db-isolation.md` (creado en Phase v2)
- `agent-os/standards/global/git-workflow.md` (worktree topology)

## Estrategia

1. Crear worktree desde `dev`: `git worktree add trees/feat-worktree-db-iso -b feat/worktree-db-iso dev`
2. Decidir approach: (a) env var override en `dev-start.sh` que asigna slot 1/2/3 por hash del path, o (b) Supabase CLI `--workdir` flag (verificar soporte). Recomendado (a) por simplicidad y portabilidad
3. Implementar deteccion en `dev-start.sh`: usar `git rev-parse --show-toplevel | xargs basename` para obtener slug, hashear a slot 0-9, exportar `SUPABASE_API_PORT`, `SUPABASE_DB_PORT`, etc
4. Escribir ADR-0100 documentando: problema (schema contention en paralelo), solucion (slot por worktree), trade-offs (DBs separadas no comparten seed data), alternativas consideradas (single shared, Docker volumes per worktree)
5. Smoke test con 2 worktrees abiertos en paralelo
6. PR `feat/worktree-db-iso` -> `dev`

## Agent recomendado

`supabase-specialist` para implementacion + `migrator` para ADR + `nextjs-specialist` para revisar scripts.

## Smoke checkpoint

1. Abrir 2 worktrees del repo en terminales distintos
2. En cada uno correr `pnpm dev:start`
3. Verificar con `pnpm supabase:status` en cada worktree que los puertos son distintos (slot 0 vs slot 1)
4. Correr una migration en worktree A, verificar que worktree B no la ve

## Risks / decisiones tecnicas pendientes

- Decision tecnica clave: env var override en script (recomendado, portable) vs CLI flag (depende de soporte upstream)
- Trade-off: DBs separadas significa que cada worktree necesita su propio seed (puede ser costoso). Documentar en ADR
- Resource usage: N worktrees = N Supabase instances = N Docker containers. Para 5+ paralelos monitor RAM
- Como manejar shared schema state (auth.users del usuario dev)? Documentar workflow de re-seed por worktree

## Prompt para el nuevo thread (copy-paste)

```
Objetivo: Supabase project per worktree en Pareto para evitar schema contention en desarrollo paralelo.

Contexto: hoy todos los worktrees usan slot 0 compartido (puertos 54321/54322). Migrations en worktree A bloquean lecturas en worktree B.

Files:
- Editar scripts/dev-start.sh: detectar path del worktree, asignar slot 0-9 por hash del basename
- Crear docs/decisions/0100-per-worktree-supabase-isolation.md (ADR)
- Standard guia: agent-os/standards/supabase/worktree-db-isolation.md

Estrategia:
1. Worktree: git worktree add trees/feat-worktree-db-iso -b feat/worktree-db-iso dev
2. Decidir approach (env var override en script vs CLI flag). Recomendado: env var
3. Implementar deteccion en dev-start.sh (git rev-parse --show-toplevel + hash a slot)
4. ADR documentando problema, solucion, trade-offs
5. Smoke: 2 worktrees en paralelo, pnpm dev:start en cada, supabase:status muestra puertos distintos

Risks: trade-off de DBs separadas sin shared seed, RAM con 5+ worktrees, decision env var vs CLI flag.

Delegar implementacion a supabase-specialist, ADR a migrator.
```
