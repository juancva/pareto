# Dead-weight scan: pareto :: 2026-05-10

Skill: `/find-dead-weight` (v1.0). Read-only run. Generated por sub-agent general-purpose.

## Resumen ejecutivo

Encontre **62 cosas que el repo carga sin usar**: codigo, paquetes (dependencies), referencias en memoria. La mayoria del peso (36 items) son paquetes instalados que ya nadie importa. Sacarlos da tres beneficios concretos: (1) `pnpm install` mas rapido, (2) menos confusion para la IA cuando lee el repo, (3) menos peso al forkear el template. Las dimensiones de docs, ADRs, assets, y comentarios viejos quedaron limpias (cero hallazgos).

Top 3 para borrar primero (alta confianza, riesgo bajo):

1. **Paquetes de UI sin uso en web** (`@dnd-kit/*`, `cmdk`, `culori`, `motion`, `react-colorful`, `react-dropzone`, `recharts`, `vaul`, `@tiptap/extension-bubble-menu`). Cero imports en el codigo. `vaul` quedo obsoleto por ADR-0084 (shadcn Sheet lo reemplaza).
2. **React Navigation en mobile**. Mobile usa Expo Router (router basado en archivos), no React Navigation. Sacar `@react-navigation/bottom-tabs`, `@react-navigation/elements`, `@react-navigation/native`.
3. **`apps/web/lib/storage/constants.ts`**: 4 constantes exportadas (`MIME_LABELS`, `IMAGE_COMPRESSION_OPTIONS`, `UPLOAD_MAX_RETRIES`, `UPLOAD_RETRY_DELAYS_MS`) que nadie importa. Borrar el archivo o trim de exports.

## Totales

| Dim | Que es | Hallazgos | Severity default |
|-----|--------|-----------|------------------|
| 1 code | Codigo sin uso (exports, archivos) | 5 | should-fix |
| 2 deps | Paquetes instalados sin uso | 36 | should-fix |
| 3 docs | Documentos huerfanos en `docs/` | 0 | clean |
| 4 adrs | ADRs viejos citados en docs activas | 0 | clean |
| 5 memory | Rutas en memoria que ya no existen | ~21 | nice-to-have |
| 6 assets | Imagenes/SVGs sin uso | 0 | clean |
| 7 comments | Bloques comentados o TODOs viejos | 0 | clean |

## Dimension 1: codigo sin uso

| Severity | Path | Symbol | Action |
|---|---|---|---|
| should-fix | `apps/web/lib/storage/constants.ts` | 4 const exports | borrar archivo o exports |
| should-fix | `apps/web/components/data-table/table-pagination-shared.tsx` | `TablePaginationPrevNext` | remove export |
| should-fix | `apps/web/lib/observability/flags.ts` | `isFeatureEnabled` | remove export o conectar |
| should-fix | `apps/web/lib/actions/admin/upsert-legal-page.ts` | type `UpsertLegalPageInput` | remove |
| should-fix | `apps/mobile/src/lib/notifications/register.ts` | `usePushRegistration` | remove (push es stub) |

Cero archivos completamente huerfanos.

## Dimension 2: dependencias sin uso

### web prod (15)

`@dnd-kit/core`, `@dnd-kit/modifiers`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `@react-email/components`, `@tiptap/extension-bubble-menu`, `clsx`, `cmdk`, `culori`, `motion`, `react-colorful`, `react-dropzone`, `recharts`, `tailwind-merge`, `vaul`.

**Validar antes de borrar** (posibles falsos positivos):
- `clsx` y `tailwind-merge`: probablemente usados por el helper `cn()` que combina clases Tailwind. Confirmar.
- `@react-email/components`: revisar `lib/email/` antes de borrar.
- `motion`: revisar conflicto con `framer-motion` (memoria 2026-04-06 dice que `motion` fue agregado, pero quiza el nombre del paquete real es `framer-motion`).

### web dev (9)

`eslint-config-expo` (es mobile, mal ubicado), `@eslint/eslintrc` (flat config no lo necesita), `@tailwindcss/typography`, `@testing-library/user-event`, `@types/culori`, `lint-staged`, `prettier-plugin-tailwindcss`, `shadcn` (CLI, no dep), `tw-animate-css`.

### mobile prod (11)

`@react-navigation/bottom-tabs`, `@react-navigation/elements`, `@react-navigation/native`, `@rn-primitives/avatar`, `@rn-primitives/progress`, `@rn-primitives/separator`, `expo-auth-session`, `expo-font`, `expo-status-bar` (validar: layouts pueden usarlo aunque knip no lo detecte), `@pareto/types`, `@pareto/utils`.

### Bonus: unlisted (lo opuesto, usado pero no declarado)

No es dead-weight pero sale del mismo scan y vale la pena arreglar:
- `expo-updates` referenciado en `apps/mobile/app.json` pero no declarado.
- `postcss-load-config`, `server-only` (usado en 5 archivos pero nunca declarado).
- `@pareto/config` referenciado en `packages/ui/tsconfig.json`.

## Dimension 3: docs

0 hallazgos. Todos los `.md` bajo `docs/` estan indexados en `docs/index.yml` o linkeados desde otro doc/codigo.

## Dimension 4: ADRs

0 hallazgos. Cero ADRs marcados Superseded/Deprecated/Rejected estan citados en docs activas sin marca de superseded.

## Dimension 5: memoria con rutas que ya no existen

~21 paths actionable (de 506 paths totales escaneados; el resto son falsos positivos: paths genericos, placeholders, URLs externas).

Causas:
- **Migration squash (2026-05-05):** los nombres de archivos de migracion pre-squash desaparecieron.
- **Rename `blueprint-master` -> `pareto-master`:** memoria todavia referencia paths viejos como `agent-os/specs/blueprint-master/plan-status.yml`.
- **Tabs/secciones consolidadas:** `notifications-tab.tsx`, `sessions-list.tsx` ya no existen.
- **Skill paths sin prefijo:** memoria extrajo paths de skills sin el prefijo `~/.claude/`.

Sample paths missing:
- `agent-os/specs/blueprint-master/plan-status.yml`
- `apps/web/components/account/notifications-tab.tsx`
- `apps/web/components/account/sessions-list.tsx`
- `apps/web/lib/hooks/use-realtime-admin-users.ts`
- `apps/web/lib/supabase/edge.ts`
- `docs/qa/baselines/2026-05-03-phase-5-closure.md`
- 8 migration files squashed
- `docs/decisions/0084-...md` (placeholder no resuelto)

**Recomendacion:** correr `/check-what-needs-updating` y luego `/update-docs` para refrescar memoria. NO borrar manualmente; estos pointers se regeneran.

## Dimension 6: assets

0 hallazgos. Todos los archivos en `public/`, `apps/web/public/`, `apps/mobile/assets/` estan referenciados o son convention-served (favicon, robots.txt).

## Dimension 7: comentarios y TODOs

0 hallazgos. Cero bloques comentados de 5+ lineas y cero TODOs con git blame >90 dias.

## Como aplicar la limpieza

Por dimension, en commits separados. Despues de cada batch corre: `pnpm lint && npx tsc --noEmit && pnpm test:critical`. Si rojo, revierte el batch.

### Batch 1: dim 2 web prod (alta confianza)

```bash
pnpm --filter @pareto/web remove \
  @dnd-kit/core @dnd-kit/modifiers @dnd-kit/sortable @dnd-kit/utilities \
  cmdk culori motion react-colorful react-dropzone recharts vaul \
  @tiptap/extension-bubble-menu
git commit -am "chore(deps): remove unused web ui packages"
```

**Validar antes:** confirmar `clsx`, `tailwind-merge`, `@react-email/components` (revisar `lib/utils.ts` `cn()` y `lib/email/`).

### Batch 2: dim 2 web dev

```bash
pnpm --filter @pareto/web remove -D \
  @eslint/eslintrc @testing-library/user-event @types/culori \
  eslint-config-expo lint-staged shadcn
git commit -am "chore(deps): remove unused web devDependencies"
```

### Batch 3: dim 2 mobile

```bash
pnpm --filter @pareto/mobile remove \
  @react-navigation/bottom-tabs @react-navigation/elements @react-navigation/native \
  @rn-primitives/avatar @rn-primitives/progress @rn-primitives/separator \
  expo-auth-session expo-font @pareto/types @pareto/utils
git commit -am "chore(deps): remove unused mobile packages"
```

**Validar antes:** `expo-status-bar` puede ser usado en layouts.

### Batch 4: dim 1 codigo

```bash
# revisar y borrar manualmente cada export muerto:
# - apps/web/lib/storage/constants.ts (4 const exports)
# - apps/web/components/data-table/table-pagination-shared.tsx (TablePaginationPrevNext)
# - apps/web/lib/observability/flags.ts (isFeatureEnabled)
# - apps/web/lib/actions/admin/upsert-legal-page.ts (UpsertLegalPageInput)
# - apps/mobile/src/lib/notifications/register.ts (usePushRegistration)
git commit -am "refactor: remove dead exports"
```

### Batch 5: dim 5 memoria

```bash
# correr skills, no editar memoria a mano:
# /check-what-needs-updating
# /update-docs
```

## Verificacion final

Despues de aplicar todo:

```bash
pnpm lint && \
npx tsc --noEmit && \
pnpm test:critical && \
pnpm build
```

Si todo verde, push. Si rojo, revertir el batch que rompio y diagnosticar.

## Notas

- Sub-agent creo `/Users/juancamilovasquezardila/code/pareto/knip.json` con la config recomendada en `references/dimensions.md`. Mantener para futuras corridas.
- Output raw del scan en `/tmp/knip-pareto.json` y `/tmp/dw-*.txt`.
- Para volver a correr: `/find-dead-weight` desde raiz del repo. Para arreglar automatico: `/find-dead-weight --fix`.
