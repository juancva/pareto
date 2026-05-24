# Handoff: README redesign + AOS-first positioning

> **Origen:** docs/research/2026-05-23-build-new-reverse-engineering.md ESCALATE PH-02 + PH-05 + PH-06 (cluster)
> **Tier:** ESCALATE applied via /decide-for-me aggressive (2026-05-23)
> **Estimacion:** S (3-4h)

## Objetivo

Rediseñar README.md para que lidere con Agent OS como diferenciador, divida marketing vs developer content en 2 archivos, y posicione Pareto como "batteries-included AI-native template" sin renunciar a la opcion fork-light (cubierto en handoff #09).

## Contexto

Estado actual: README.md tiene 295 lineas mezclando "que es Pareto" + "tech stack" + "mobile setup" + "fork instructions". Los visitantes de GitHub tienen 30 segundos antes de scroll; el README actual los pierde en medio del wall of text.

Decisiones tomadas (memory/escalate-decisions-build-new-2026-05-23.md):
- PH-02: split README en marketing + FORK-GUIDE.md
- PH-05: mantener batteries-included, ofrecer fork-light como segundo profile (handoff #09)
- PH-06: promover Agent OS como diferenciador primary (51 agents, 195 standards, 95 ADRs)

## Files a crear o editar

- `README.md` (rediseño completo, target 60-80 lineas)
- `FORK-GUIDE.md` (NUEVO, recibe el contenido developer actual)
- Opcional: `docs/AGENT-OS-OVERVIEW.md` si quieres separar la pitch tecnica de AOS

## Standards relevantes

- `agent-os/standards/global/staff-grade-pareto.md` (positioning Staff-grade)
- Brian Casel's README de build-new como inspiracion estructural (no copiar, ver shape)
- `~/.claude/projects/-Users-juancamilovasquezardila-code-pareto/memory/escalate-decisions-build-new-2026-05-23.md` (decisiones)

## Estrategia

1. Crear worktree desde `dev`: `git worktree add trees/feat-readme-redesign -b feat/readme-redesign dev`
2. **README.md nuevo (target 60-80 lineas):**
   - Hero (3 lineas): "Pareto - The AI-native full-stack template. Next.js + Supabase + Expo + 51 agents + 195 standards. Batteries included, AI-fluent from day one."
   - "What you get" (8-10 bullets): apps web + mobile, Supabase auth con RLS, observability, Resend, Stripe ready, etc.
   - "Why AI-native" (3-5 lineas): Agent OS integrado, 51 agents pre-configured, 195 standards codified, DAC documentation system, /find-skills + /create-artifact + 100+ comandos
   - Quick start (3 comandos): clone, pnpm install, pnpm dev:start
   - "For developers" link a FORK-GUIDE.md
   - "For commercial use" link a LICENSE
3. **FORK-GUIDE.md nuevo:**
   - Move el contenido developer-detail actual del README aqui
   - Setup detallado (Supabase, Expo, env vars)
   - Mobile setup
   - Architecture overview con links a DAC
   - Standards table
4. Verificar links internos no se rompan: `grep -rn "README.md#" .` + ajustar anchors
5. Visual QA: open both files en GitHub preview, verificar render
6. PR feat/readme-redesign -> dev

## Agent recomendado

`general-purpose` o tu mismo. NO requiere especialista (cambio de docs).

## Smoke checkpoint

- `wc -l README.md` debe estar entre 60-100 lineas.
- `wc -l FORK-GUIDE.md` mas largo (~200-300 lineas).
- Render en GitHub: navegar al repo y verificar que el README hero se ve crisp.
- Links: `grep -rn "FORK-GUIDE.md" README.md` debe encontrar 1+ ref.

## Risks / decisiones tecnicas pendientes

- ¿Mantener "Quick start" exactamente como build-new (3 comandos) o agregar onboarding gradient (3 + opcional mobile + opcional advanced)? Recomendar: 3 comandos minimo, link a FORK-GUIDE.md para mas.
- ¿AOS section en README hero o separar a docs/AGENT-OS-OVERVIEW.md? Si va en README, ocupa 3-5 lineas; si separa, README mas limpio pero forkers tienen que click. Recomendar: 3 lineas en README + link a overview detallado.
- ¿Translation? Si Pareto target es global, README en EN; si target latino, considerar EN + ES. Decision: empezar EN, escalar despues.

## Prompt para el nuevo thread (copy-paste)

```
Objetivo: rediseñar README.md de Pareto para liderar con AOS como diferenciador,
dividir en README.md (marketing 60-80 lineas) + FORK-GUIDE.md (developer detail).

Decisiones tomadas en sesion previa (2026-05-23):
- Promover Agent OS como moat: 51 agents + 195 standards + 95 ADRs.
- Mantener batteries-included como positioning principal.
- Fork-light como second profile (handoff #09 separado).

Inputs:
- docs/research/2026-05-23-build-new-reverse-engineering.md (ESCALATE 1, 4, 5)
- memory/escalate-decisions-build-new-2026-05-23.md (decisiones)
- README.md actual (295 lineas, mezcla todo)

Plan:
1. Worktree: git worktree add trees/feat-readme-redesign -b feat/readme-redesign dev
2. Rediseñar README.md a 60-80 lineas: hero + what you get + why AI-native + quick start + link
3. Crear FORK-GUIDE.md con el detalle developer actual
4. Verificar links no se rompen
5. PR feat/readme-redesign -> dev

Antes de empezar: leer el reporte + memory para tener contexto completo.
Despues: visual QA en GitHub preview antes de PR.
```
