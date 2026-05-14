# Dead-weight cleanup plan: pareto :: 2026-05-10

Plan temporal para limpiar lo encontrado por `/find-dead-weight`. Cada batch es 1 commit, en orden. Despues de cada batch: lint + typecheck + test:critical + build. Si rojo, revertir ese batch y diagnosticar.

Reporte fuente: `docs/qa/2026-05-10-dead-weight-scan/report.md`.

## Estado global

- [x] Batch 0: pre-flight (knip.json committed, branch ready)
- [ ] Batch 1: deps web prod alto-confianza
- [ ] Batch 2: deps web prod con-validacion (clsx, tailwind-merge, motion, @react-email/components)
- [ ] Batch 3: deps web dev
- [ ] Batch 4: deps mobile
- [ ] Batch 5: code (5 dead exports)
- [ ] Batch 6: memory sync (skills, no manual edit)

## Gate por batch (obligatorio)

```bash
pnpm install && \
pnpm lint && \
npx tsc --noEmit && \
pnpm test:critical && \
pnpm build
```

Si pasa: `git add -A && git commit` con el mensaje sugerido. Si falla: `git restore .` o `git checkout -- .` y reportar en este plan que el batch necesita revision manual.

---

## Batch 1: deps web prod alto-confianza

**Riesgo:** bajo. Paquetes con cero imports detectados por knip.

**Cambios:**

```bash
pnpm --filter @pareto/web remove \
  @dnd-kit/core @dnd-kit/modifiers @dnd-kit/sortable @dnd-kit/utilities \
  cmdk culori react-colorful react-dropzone recharts vaul \
  @tiptap/extension-bubble-menu
```

Excluidos a proposito (van en Batch 2 con validacion previa):
- `clsx`, `tailwind-merge` (probablemente usados por `cn()` helper en `lib/utils.ts`)
- `motion` (verificar vs `framer-motion` que esta en memoria)
- `@react-email/components` (revisar `lib/email/`)

**Gate + commit:**

```bash
# despues de pasar el gate:
git commit -am "chore(deps): remove unused web prod packages

Removes 11 packages flagged by knip with zero imports:
- @dnd-kit/* (4 packages, drag-drop never wired)
- cmdk, culori, react-colorful, react-dropzone, recharts
- vaul (superseded by shadcn Sheet, ADR-0084)
- @tiptap/extension-bubble-menu (tiptap stays)

See docs/qa/2026-05-10-dead-weight-scan/report.md"
```

**Al terminar:** marcar `- [x] Batch 1` en este archivo y leer Batch 2.

---

## Batch 2: deps web prod con validacion

**Riesgo:** medio. Cada paquete necesita validacion antes de remover.

**Validaciones:**

```bash
# clsx y tailwind-merge: revisar cn() helper
grep -rn "from ['\"]clsx['\"]" apps/web/lib apps/web/components | head
grep -rn "from ['\"]tailwind-merge['\"]" apps/web/lib apps/web/components | head

# motion vs framer-motion
grep -rn "from ['\"]motion['\"]" apps/web | head
grep -rn "from ['\"]framer-motion['\"]" apps/web | head

# @react-email/components
ls apps/web/lib/email/ 2>/dev/null
grep -rn "@react-email" apps/web | head
```

**Decision tree:**
- Si `cn()` usa clsx + tailwind-merge: NO remover (knip falso positivo, dejar nota).
- Si grep encuentra `from "motion"`: NO remover. Si solo `framer-motion`: SI remover `motion`.
- Si `lib/email/` existe y usa `@react-email`: NO remover. Si vacio: remover.

**Commit:** solo lo realmente sin uso. Mensaje: `chore(deps): remove validated unused web packages (X of 4)`.

**Al terminar:** marcar `- [x] Batch 2` y leer Batch 3.

---

## Batch 3: deps web dev

**Cambios:**

```bash
pnpm --filter @pareto/web remove -D \
  @eslint/eslintrc @testing-library/user-event @types/culori \
  eslint-config-expo lint-staged shadcn
```

Notas:
- `@eslint/eslintrc`: flat config no lo necesita.
- `eslint-config-expo`: es para mobile, mal ubicado.
- `shadcn`: CLI, no dep.
- `lint-staged`: revisar si hay husky configurado antes de remover (`cat package.json | grep lint-staged`). Si husky no esta, remover.

**Excluidos pendientes de revision** (no remover en este batch):
- `@tailwindcss/typography`: revisar `tailwind.config.ts` plugins array antes.
- `prettier-plugin-tailwindcss`: revisar `.prettierrc` plugins antes.
- `tw-animate-css`: revisar `globals.css` `@import` antes.

**Commit:** `chore(deps): remove unused web devDependencies`.

**Al terminar:** marcar `- [x] Batch 3` y leer Batch 4.

---

## Batch 4: deps mobile

**Cambios:**

```bash
pnpm --filter @pareto/mobile remove \
  @react-navigation/bottom-tabs @react-navigation/elements @react-navigation/native \
  @rn-primitives/avatar @rn-primitives/progress @rn-primitives/separator \
  expo-auth-session expo-font @pareto/types @pareto/utils
```

Notas:
- `@react-navigation/*`: mobile usa Expo Router, no react-navigation.
- `@pareto/types`, `@pareto/utils`: workspace packages no consumidos por mobile.

**Validar antes:**

```bash
grep -rn "expo-status-bar" apps/mobile | head
# si layouts lo usan, NO incluir en remove (knip falso positivo)
```

**Commit:** `chore(deps): remove unused mobile packages`.

**Al terminar:** marcar `- [x] Batch 4` y leer Batch 5.

---

## Batch 5: code (dead exports)

**Cambios manuales** (revisar cada archivo antes de tocar):

1. `apps/web/lib/storage/constants.ts`: 4 const exports muertos
   - `MIME_LABELS`, `IMAGE_COMPRESSION_OPTIONS`, `UPLOAD_MAX_RETRIES`, `UPLOAD_RETRY_DELAYS_MS`
   - Si el archivo solo tiene esos 4: `git rm`. Si tiene mas: editar y dejar los usados.

2. `apps/web/components/data-table/table-pagination-shared.tsx`: remover export `TablePaginationPrevNext`. Verificar primero: `grep -rn TablePaginationPrevNext apps/web`.

3. `apps/web/lib/observability/flags.ts`: `isFeatureEnabled` sin uso. Verificar si esta documentado en standards como API publica antes de remover.

4. `apps/web/lib/actions/admin/upsert-legal-page.ts`: type `UpsertLegalPageInput` sin uso. Probablemente safe remove.

5. `apps/mobile/src/lib/notifications/register.ts`: `usePushRegistration`. Push es stub, mantener si va a usarse pronto (revisar roadmap).

**Commit:** `refactor: remove dead exports flagged by knip`.

**Al terminar:** marcar `- [x] Batch 5` y leer Batch 6.

---

## Batch 6: memory sync

**No editar memoria a mano.** Correr skills:

```bash
# en el thread principal:
/check-what-needs-updating
# revisar findings, decidir cuales aplicar
/update-docs
```

Esto refresca pointers en `MEMORY.md` y archivos asociados. El skill detecta paths muertos (~21 detectados en el scan) y los actualiza con la realidad post-squash.

**Al terminar:** marcar `- [x] Batch 6`.

---

## Verificacion final

Despues de los 6 batches:

```bash
pnpm install && pnpm lint && npx tsc --noEmit && pnpm test:critical && pnpm build
```

Si todo verde: push de la branch, abrir PR a `dev` con titulo `chore: dead-weight cleanup (2026-05-10 scan)`.

Si rojo en algun punto: revertir ese batch especifico (`git revert <sha>`), dejar nota en este plan, continuar con el siguiente.

## Re-scan opcional

```bash
/find-dead-weight --dim code,deps
# deberia salir limpio o casi limpio
```

Si quedan residuos: tunear `knip.json` o documentar como falso positivo en `references/dimensions.md`.
