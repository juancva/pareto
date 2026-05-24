# Handoff: Fork-light profile (sin ADRs heredados)

> **Origen:** docs/research/2026-05-23-build-new-reverse-engineering.md ESCALATE PH-05 + DO-03 (cluster)
> **Tier:** ESCALATE applied via /decide-for-me aggressive (2026-05-23)
> **Estimacion:** M (1-2 dias)

## Objetivo

Crear un segundo profile de fork (`fork-light`) que produzca un proyecto inicial sin los 95+ ADRs heredados de Pareto-as-product, manteniendo solo el subset foundational (5-10 ADRs arquitectonicos inviolables). Permite que forkers nuevos empiecen con context limpio sin perder la opcion full-fledged.

## Contexto

Estado actual: `scripts/create-project.sh <name>` clona Pareto completo (incluyendo 95 ADRs en docs/decisions/ + 195 standards + DAC + 51 agents). Forkers nuevos se intimidan por el volumen; pueden interpretar los ADRs como decisiones que TIENEN que adoptar cuando en realidad son referencias historicas de Pareto-as-product.

Decisiones tomadas (memory/escalate-decisions-build-new-2026-05-23.md):
- PH-05: ofrecer fork-light como segundo profile (default queda batteries-included)
- DO-03: filtrar ADRs a 5-10 foundational (logging, RLS, backend-layer, monorepo structure, security, accessibility baseline, mobile cross-platform)

## Files a crear o editar

- `scripts/create-project-light.sh` (NUEVO, paralelo a create-project.sh existente)
- `scripts/fork-profiles/foundational-adrs.txt` (NUEVO, lista de ADR IDs a preservar)
- `docs/fork-guide.md` (EDIT, agregar seccion "Choosing fork profile: full vs light")
- `docs/archive/fork-light-adrs-archive/` (NUEVO, donde van los ADRs filtered out con index)
- Opcional: `docs/decisions/0100-fork-light-profile.md` (ADR documentando esta capacidad)

## Standards relevantes

- `agent-os/standards/global/staff-grade-pareto.md` (positioning)
- `~/.claude/projects/-Users-juancamilovasquezardila-code-pareto/memory/escalate-decisions-build-new-2026-05-23.md` (decisiones)
- `docs/fork-guide.md` (current fork experience)

## Estrategia

1. Crear worktree desde `dev`: `git worktree add trees/feat-fork-light -b feat/fork-light dev`
2. **Identificar foundational ADRs:**
   - Leer todos los ADRs en `docs/decisions/` (95+)
   - Categorizar por: foundational (debe preservarse) vs historical (es Pareto-as-product context)
   - Foundational candidates: ADR-0001 (logging tables), 0020 (logging strategy), 0011 (RLS), 0034 (column allowlist), 0041 (redirect security), 0059 (monorepo structure), 0062 (backend layer), 0072 (RLS silent failures), 0088 (entity-hook SSoT), 0089 (cross-platform parity)
   - Listar en `scripts/fork-profiles/foundational-adrs.txt`
3. **Crear `scripts/create-project-light.sh`:**
   - Copia base de create-project.sh
   - Despues de clone: para cada ADR en docs/decisions/, si NO esta en foundational-adrs.txt, mover a docs/archive/fork-light-adrs-archive/
   - Agregar `docs/archive/fork-light-adrs-archive/INDEX.md` con link "Full ADR history archived; see Pareto upstream at github.com/.../docs/decisions"
   - Opcional: filtrar tambien standards no foundational (ojo, esto es mas riesgoso porque rules dependen de standards)
4. **Editar `docs/fork-guide.md`:**
   - Agregar seccion "Choosing your fork profile":
     - **Full (default):** `./scripts/create-project.sh my-app` - inherits all ADRs + standards + agents
     - **Light:** `./scripts/create-project-light.sh my-app` - inherits foundational only, archives historical
   - Cuando elegir cada uno: full = empresa, mantenimiento largo plazo, multi-team. Light = solo dev, proof-of-concept, side project.
5. **Test:**
   - Correr `./scripts/create-project-light.sh test-fork-light` en /tmp
   - Verificar: docs/decisions/ tiene solo 10 archivos
   - Verificar: docs/archive/fork-light-adrs-archive/ tiene el resto
   - Verificar: el proyecto sigue corriendo (`pnpm install && pnpm dev:start` no falla por ADR missing reference)
6. PR feat/fork-light -> dev

## Agent recomendado

`general-purpose` para investigacion + planning. Implementacion: tu mismo o `nextjs-specialist` para validar que no rompe build.

## Smoke checkpoint

- `ls docs/decisions/*.md | wc -l` en proyecto light = 10 (vs ~95 en full)
- `ls docs/archive/fork-light-adrs-archive/*.md | wc -l` = ~85
- Proyecto light corre: `pnpm install && pnpm dev:start` sin errores de referencias a ADRs movidos
- Fork-guide explica claramente cuando elegir cada profile

## Risks / decisiones tecnicas pendientes

- **Cuales ADRs son foundational?** Mi recomendacion: los 10 listados arriba. Pero puede variar por equipo. Mejor: hacer la lista configurable (foundational-adrs.txt editable) y dar el set inicial como default.
- **Filtrar tambien standards?** Risk: rules dependen de standards via cross-refs. Si filtras standards, las rules quedan rotas. Recomendacion: NO filtrar standards en v1, solo ADRs. Si futuro, considerar phase 2.
- **¿Que pasa con el technical-inventory?** Tiene refs a ADRs. Si filtras, queda con dead links. Decision: technical-inventory se preserva en full + light (es metadata, no decision).
- **Naming:** `create-project-light.sh` vs `create-project.sh --light` flag. Recomendar separate script (mas explicit).
- **Validacion automatica:** ¿agregar test que valida que un fork-light corre limpio? Si, en `.github/workflows/fork-test.yml`.

## Prompt para el nuevo thread (copy-paste)

```
Objetivo: implementar fork-light profile para Pareto. Crear scripts/create-project-light.sh
que produce un fork con solo 5-10 ADRs foundational (logging, RLS, backend-layer, monorepo,
security, etc.) y archiva el resto en docs/archive/fork-light-adrs-archive/.

Decisiones tomadas (2026-05-23):
- Mantener batteries-included como default (PH-05).
- Ofrecer fork-light como segundo profile para forkers que quieren empezar simple (DO-03).

Inputs:
- docs/research/2026-05-23-build-new-reverse-engineering.md ESCALATE PH-05 + DO-03
- memory/escalate-decisions-build-new-2026-05-23.md
- scripts/create-project.sh actual
- docs/decisions/ (95+ ADRs a categorizar)
- docs/fork-guide.md

Plan:
1. Worktree: git worktree add trees/feat-fork-light -b feat/fork-light dev
2. Categorizar ADRs (foundational vs historical), guardar lista en scripts/fork-profiles/foundational-adrs.txt
3. Crear scripts/create-project-light.sh que mueve historical a archive
4. Actualizar docs/fork-guide.md con seccion "Choosing fork profile"
5. Test en /tmp con un fork-light
6. PR feat/fork-light -> dev

Risk: NO filtrar standards en v1 (rules dependen de standards, romperias cross-refs).
```
