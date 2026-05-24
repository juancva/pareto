# CANCELED: 06 admin-design-system-route

**Canceled:** 2026-05-23 via audit (Product-Minded Staff Engineer lens)

**Reason:** ST-04 marked REVERT. "Solucion sin problema": Pareto audience (SaaS/marketplace staff engineers) already has shadcn MCP + Storybook. Live route adds maintenance without ROI for technical audience.

**See:** memory/escalate-decisions-build-new-2026-05-23.md + audit report at /tmp/audit-48-patterns.md

Original handoff content archived below (do NOT execute).

---

# Handoff: Admin Design System Live Route

> **Origen:** docs/research/2026-05-23-build-new-reverse-engineering.md hallazgo ST-04
> **Tier:** 2 (DEFER que requiere worktree + tests + verification)
> **Estimacion:** S a M (depende de scope: solo componentes vs tokens viewer interactivo)

## Objetivo

Crear page `/admin/design-system` que renderiza componentes UI + tokens (colores, spacing, tipografia) en vivo dentro de la app.

## Contexto

Pareto delega a Storybook externo (build/deploy separado, slow feedback). Build-new tiene route interna `/admin/design-system` que muestra componentes en su contexto real (mismo theme, misma auth, mismas vars CSS). Feedback instantaneo durante iteracion UI. Pareto puede tener AMBAS (live route para velocidad + Storybook para snapshots formales).

## Files a crear o editar

- `apps/web/app/(app)/admin/design-system/page.tsx` (nuevo): page server component que importa y renderiza todos los componentes UI
- Opcional: `apps/web/app/(app)/admin/design-system/components/tokens-viewer.tsx` (nuevo): client component que renderiza color palette + spacing scale + typography scale desde tokens

## Standards relevantes (ya existentes en Pareto)

- `agent-os/standards/frontend/admin-design-system-route.md` (creado en Phase v2)
- `agent-os/standards/frontend/admin-ui-patterns.md`
- `agent-os/standards/frontend/design-first-workflow.md`

## Estrategia

1. Crear worktree desde `dev`: `git worktree add trees/feat-design-system-route -b feat/design-system-route dev`
2. Listar componentes a mostrar: importar todos los exports de `packages/ui` y `apps/web/components/ui/` (Button, Input, Card, Dialog, Sheet, Badge, DataTable, Pagination, etc)
3. Estructurar page por secciones: Typography (h1-h6, p, label), Colors (palette con OKLCH values), Spacing (8px grid visual), Components (cada uno con sus variants)
4. Cada componente renderiza variants principales (Button: default/secondary/destructive/ghost; Badge: default/secondary/destructive)
5. Auth gate: usar layout existente de `(app)/admin/` (ya verifica role admin)
6. Decidir scope: M (solo componentes con variants) o L (agregar interactive states + props playground). Empezar con M
7. Considerar agregar route a sidebar admin nav
8. PR `feat/design-system-route` -> `dev`

## Agent recomendado

`ui-builder` para implementar + `frontend-reviewer` para verificar que respeta `admin-ui-patterns.md`.

## Smoke checkpoint

1. Correr `pnpm dev`, autenticarse como admin
2. Navegar a `/admin/design-system`
3. Verificar que todos los componentes renderizan sin error
4. Verificar que tokens (colores, spacing) se ven correctos en light + dark mode
5. Tab key navigation funciona (a11y baseline)

## Risks / decisiones tecnicas pendientes

- Scope creep: facil que crezca a "Storybook lite" con stories interactivas. Mantener scope inicial pequeno (M)
- Si se agrega tokens viewer, requiere client component (use of CSS vars at runtime). Decidir si vale el peso
- Que componentes incluir? Decision: empezar con los del design system core (packages/ui), no incluir feature-specific
- Risk: si page renderiza N componentes pesados (DataTable con dummy data), bundle puede crecer. Usar dynamic imports si es problema
- A11y: si page tiene 50+ componentes en una sola ruta, lighthouse score puede bajar por DOM size

## Prompt para el nuevo thread (copy-paste)

```
Objetivo: crear page /admin/design-system en Pareto que renderiza componentes + tokens en vivo dentro de la app.

Contexto: hoy Pareto delega a Storybook externo. Live route da feedback instantaneo en mismo theme/auth/vars.

Files:
- Crear apps/web/app/(app)/admin/design-system/page.tsx
- Opcional: apps/web/app/(app)/admin/design-system/components/tokens-viewer.tsx (client)
- Standard guia: agent-os/standards/frontend/admin-design-system-route.md

Estrategia:
1. Worktree: git worktree add trees/feat-design-system-route -b feat/design-system-route dev
2. Importar componentes de packages/ui + apps/web/components/ui/
3. Secciones: Typography, Colors (OKLCH palette), Spacing (8px grid visual), Components (con variants)
4. Auth gate via layout (app)/admin/ existente
5. Scope inicial: M (componentes + tokens basicos), no playground interactivo
6. Smoke: navegar /admin/design-system como admin, todo renderiza en light + dark

Risks: scope creep a "Storybook lite", DOM size si crece mucho, dynamic imports si bundle pesa.

Delegar a ui-builder + revision por frontend-reviewer.
```
