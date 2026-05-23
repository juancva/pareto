# Agent C: UI/UX, Design System, Tailwind, Naming, Folder Structure

## Hallazgos (20 total)

### HALLAZGO #1: Tailwind v4 adoption + @theme directive
- bucket: design-system
- severity: should-adopt (Pareto YA esta en v4, comparar approaches)
- effort: M
- value: H
- citation: build-new/app/frontend/styles/design-system.css:10-31
- pareto_state: apps/web/app/globals.css:35-81 (Pareto YA usa v4 con @theme inline)
- description: Build-new usa Tailwind v4 con @theme block (CSS-first). Pareto usa @theme inline (reflejando @pareto/config/tailwind/tokens.ts). Ambos son v4. Build-new mas directo (CSS-first), Pareto mas programmatic (JS source).

### HALLAZGO #2: Design System Live Route
- bucket: standard
- severity: should-adopt
- effort: S
- value: H
- citation: build-new/app/javascript/pages/admin/design-system.tsx (route /admin/design-system)
- pareto_state: absent (Pareto delega a Storybook externo)
- description: Build-new tiene route en vivo que renderiza design system con feedback instantaneo. Pareto delega a Storybook (separate build/deploy). Build-new gana en rapidez iterativa.

### HALLAZGO #3: Semantic HTML base styling vs CVA-only
- bucket: design-system
- severity: must-adopt
- effort: M
- value: H
- citation: build-new/app/frontend/styles/design-system.css:51-245 (layer base con h1-h6, a, p, label auto-estilizados)
- pareto_state: apps/web/app/globals.css:91-108 (only basic resets, no semantic base)
- description: Build-new: <h1> automaticamente recibe font-size, color, font-family sin className. Pareto: shadcn enforces utility-first. Build-new es DRY, reduce className noise en content-heavy pages.

### HALLAZGO #4: Button CVA architecture
- bucket: ui-ux
- severity: nice-to-have
- effort: XS
- value: M
- citation: build-new/app/frontend/components/ui/button.tsx:7-28 (CVA simple 6 variants)
- pareto_state: apps/web/components/ui/button.tsx (CVA complex ~15 variants, aria-states)
- description: Build-new minimal con .btn classes en CSS; Pareto verbose con aria-states en CVA. Build-new mas mantenible si estilos cambian frecuentemente.

### HALLAZGO #5: Naming convention: AppShell vs AuthShell vs AdminShell
- bucket: standard
- severity: nice-to-have
- effort: XS
- value: M
- citation: build-new/app/frontend/components/AppShell.tsx, AuthShell.tsx, AdminShell.tsx
- pareto_state: apps/web/app/(app)/layout.tsx, (auth)/layout.tsx (route groups)
- description: Build-new: nombra layout exports como compound components. Pareto: usa route groups Next.js. Ambas validas, no hay ganador.

### HALLAZGO #6: Theme switching: applyTheme + useTheme vs next-themes
- bucket: design-system
- severity: should-adopt
- effort: S
- value: M
- citation: build-new/app/frontend/lib/theme.ts:23-61 (custom hook + localStorage + media listener)
- pareto_state: probable next-themes (verificar)
- description: Build-new tiene useTheme custom solido (lazy init, system pref fallback). Pareto deberia documentar si usa next-themes.

### HALLAZGO #7: Folder structure: app/javascript vs app/frontend split
- bucket: standard
- severity: nice-to-have
- effort: XS
- value: M
- citation: build-new/app/javascript/pages/* vs app/frontend/components/
- pareto_state: apps/web/ monolito Next.js
- description: Stack-specifico. Build-new es Inertia + Rails + Vite. Pareto es Next.js. No comparable sin contexto framework.

### HALLAZGO #8: path alias @/* apunta a app/frontend/* consistency
- bucket: standard
- severity: nice-to-have
- effort: XS
- value: L
- citation: build-new/tsconfig.app.json:22-24
- pareto_state: Pareto probable @/* a apps/web/
- description: Convencion clara en ambos. Documentar el alias en README.

### HALLAZGO #9: Component naming PascalCase singular
- bucket: standard
- severity: nice-to-have
- effort: XS
- value: M
- citation: build-new components/ (MainNav.tsx, AppShell.tsx) y ui/ (button.tsx exports Button)
- pareto_state: Pareto sigue shadcn pattern (similar)
- description: Ambos siguen shadcn conventions. Perfectamente alineados.

### HALLAZGO #10: Modal/Dialog + Sheet pattern clarity
- bucket: ui-ux
- severity: should-adopt (BUILD-NEW should-adopt de Pareto, no al reves)
- effort: S
- value: H
- citation: build-new/app/frontend/components/ui/dialog.tsx (wraps Radix simple, sin documentar cuando)
- pareto_state: agent-os/standards/frontend/modal-sheet-drawer-patterns.md (comprehensive decision tree)
- description: Pareto YA TIENE standard maduro. Build-new debe aprender de Pareto aqui.

### HALLAZGO #11: Component @layer organization
- bucket: design-system
- severity: should-adopt
- effort: S
- value: M
- citation: build-new/app/frontend/styles/design-system.css:150-245 (@layer components con .btn, .form-control, .badge, .modal, .toggle-button, .callout)
- pareto_state: apps/web/app/globals.css:91-108 (only @layer base)
- description: Build-new: CSS components layer explicita. Permite escribir <button className="btn btn-primary"> sin CVA. Pareto: relies entirely on CVA. Pareto podria agregar @layer components para reducir CVA verbosity.

### HALLAZGO #12: Typography base styling responsive
- bucket: design-system
- severity: should-adopt
- effort: S
- value: M
- citation: build-new/app/frontend/styles/design-system.css:68-85 (h1 1.75rem -> 2.25rem at 400px, auto letter-spacing)
- pareto_state: agent-os/standards/frontend/typography-spacing-system.md (probable utility-driven)
- description: Build-new: h1-h6 scales responsive sin utilities. Pareto: requiere utilities (text-2xl). Build-new mas mantenible.

### HALLAZGO #13: Color system: oklch format consistent
- bucket: design-system
- severity: nice-to-have
- effort: XS
- value: M
- citation: build-new uses mixed oklch() + hex; Pareto pura oklch()
- pareto_state: apps/web/app/globals.css:111-189 (todo oklch)
- description: Pareto mas consistente. Build-new podria migrar a oklch puro.

### HALLAZGO #14: Data table component pattern
- bucket: ui-ux
- severity: nice-to-have
- effort: M
- value: M
- citation: build-new ui/data-table.tsx (shadcn wrapper minimal)
- pareto_state: components/data-table/ (full directory: filtering, sorting, pagination)
- description: Build-new simple, Pareto maduro. Pareto adelante.

### HALLAZGO #15: Form libraries: Inertia useForm vs react-hook-form + Zod
- bucket: standard
- severity: skip:stack-incompatible
- effort: M
- value: H
- citation: build-new usa Inertia.useForm; Pareto usa react-hook-form + Zod
- description: Incompatible por stack. Ambas correctas para su contexto.

### HALLAZGO #16: Storybook vs Live Design System Route (trade-off)
- bucket: standard
- severity: should-adopt
- effort: M
- value: H
- citation: build-new /admin/design-system live route vs Pareto Storybook external
- description: Decision arquitectonica. Build-new gana en velocidad iterativa; Pareto en isolation+reuse. Pareto podria considerar live route ALSO.

### HALLAZGO #17: Marker comments for code generation
- bucket: standard
- severity: nice-to-have
- effort: S
- value: L
- citation: build-new uses // bm-design-system: prefix en comments
- pareto_state: no markers
- description: Util para tracking componentes shadcn (audit trail). Pareto podria adoptar.

### HALLAZGO #18: Admin ui-patterns standard
- bucket: standard
- severity: nice-to-have
- effort: S
- value: M
- citation: build-new tiene /admin/* pages pero no estandar
- pareto_state: agent-os/standards/frontend/admin-ui-patterns.md (exists)
- description: Pareto adelante. Build-new debe crearlo.

### HALLAZGO #19: Spacing scale documentation explicita
- bucket: standard
- severity: should-adopt (BUILD-NEW should-adopt de Pareto)
- effort: S
- value: H
- citation: build-new design-system.css implicito; Pareto tiene tabla
- pareto_state: agent-os/standards/frontend/spacing-scale.md (hairline, micro, compact, etc)
- description: Pareto adelante con tabla explicita.

### HALLAZGO #20: Accessibility baseline adoption
- bucket: standard
- severity: should-adopt (BUILD-NEW should-adopt)
- effort: M
- value: H
- citation: build-new dialog.tsx tiene sr-only, button focus-visible:ring (scattered)
- pareto_state: agent-os/standards/frontend/accessibility-baseline.md
- description: Pareto formalizado. Build-new patrones scattered.
