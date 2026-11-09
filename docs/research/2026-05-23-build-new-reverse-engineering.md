# Reverse engineering: `buildermethods/build-new` aplicado a Pareto

Fecha: 2026-05-23
Autor: analisis automatico (8 sub-agentes Claude Code)
Plan ejecutado: `~/.claude/plans/fuzzy-seeking-valley.md`

## Resumen ejecutivo

Clonamos el template `build-new` de Brian Casel (creador de Agent OS), analizamos su stack (Rails 8 + Inertia.js + React 19 + PostgreSQL + Solid Trifecta) en 4 dimensiones paralelas, consolidamos 79 hallazgos crudos en 48 unicos, y los cruzamos contra el ecosystem Pareto (195 standards, 95 ADRs, 51 agents user-level, 28 rules project). Resultado: 6 must-adopt, 15 should-adopt, 14 nice-to-have, 7 skip por incompatibilidad de stack (Rails-only), 5 donde Pareto ya esta adelante, 6 reflexiones de filosofia. La sorpresa principal es que Brian NO incluye Agent OS en su propio template (Pareto va mucho mas alla en ese aspecto), pero si tiene patrones puntuales (per-worktree DB isolation, llms.txt convention, footgun pedagogy, mandatory page metadata) que llenan gaps reales en Pareto. El gap mas critico es **security scanning ausente en CI de Pareto** (cero CodeQL/npm audit/Snyk), seguido de **per-worktree DB isolation** (Pareto multi-worktree comparte slot 0 de Supabase).

## Tabla de contenidos

- [PARTE A: Hallazgos del template build-new](#parte-a-hallazgos-del-template-build-new)
  - [Top 10 hallazgos](#top-10-hallazgos)
  - [Matriz completa por bucket](#matriz-completa-por-bucket)
  - [Skip list con razones](#skip-list-con-razones)
  - [Reflection items](#reflection-items-no-son-accion)
- [PARTE B: Propuestas de cambios a Pareto](#parte-b-propuestas-de-cambios-a-pareto)
  - [B.1 Standards (12 CREATE + 6 EDIT + 2 KEEP)](#b1-standards-agent-e)
  - [B.2 Skills/Agents/Rules (7 NEW + 4 EDIT + 1 PROMOTE)](#b2-skillsagentsrules-agent-f)
  - [B.3 CLAUDE.md / MEMORY (4 NEW MEMORY + 2 EDIT)](#b3-claudemd--memory-agent-g)
- [PARTE C: Roadmap top 5](#parte-c-roadmap-top-5-mayor-roi)
- [Appendix A: Stack comparison](#appendix-a-stack-comparison)
- [Appendix B: Patrones literales de build-new](#appendix-b-patrones-literales-de-build-new-citas)

---

## PARTE A: Hallazgos del template build-new

### Top 10 hallazgos

| # | Hallazgo | Bucket | Severity | Effort | Value | Brecha vs Pareto en 1 linea |
|---|---|---|---|---|---|---|
| 1 | Security scanning en CI (CodeQL / npm audit / Snyk) | security | must-adopt | M | H | Pareto CI tiene cero security scanning; inaceptable para template forkable |
| 2 | llms.txt en triada con robots.txt + sitemap | standard | must-adopt | XS | H | Pareto no tiene llms.txt; implementable en <30 min, captura AI crawlers |
| 3 | Per-worktree DB isolation (Supabase project-per-worktree) | code-pattern | must-adopt | M | H | Pareto multi-worktree comparte slot 0, causa schema contention en paralelo |
| 4 | Mandatory page metadata enforcement (lint-gate en CI) | standard | must-adopt | S | H | Pareto tiene base layout metadata pero per-route opt-in, gaps SEO silenciosos |
| 5 | SSR smoke test (render + POST + assert head tags) | ci-cd | must-adopt | M | H | Pareto no valida que metadata realmente llegue al HTML (SSR drift posible) |
| 6 | Footgun pedagogy en CLAUDE.md (problema antes de la regla) | philosophy | should-adopt | S | H | Pareto lista standards sin explicar "por que esto te atrapara" |
| 7 | Parameter logging sanitizer (passw/token/email redactados) | security | should-adopt | S | H | Pareto logError() sin redaccion; risk de PII en server logs |
| 8 | Design system live route /admin/design-system | standard | should-adopt | S | H | Pareto delega a Storybook externo; live route acelera iteracion UI |
| 9 | CI paralelo: 5 jobs separados | ci-cd | should-adopt | M | H | Pareto CI monolitico; un fallo oculta los demas |
| 10 | Generator markers (bm-design-system:start/end) para regen non-destructiva | standard | should-adopt | M | H | Pareto no tiene markers; regenerar seccion destruye custom fuera de ella |

### Matriz completa por bucket

Detalle exhaustivo de los 48 hallazgos en `/tmp/build-new-analysis-out/synthesis.md` (preservado al final del analisis). Resumen por bucket:

#### philosophy (6 hallazgos)

| ID | Hallazgo | Severity | Description corta |
|---|---|---|---|
| PH-01 | Footgun pedagogy: problema antes de regla | should-adopt | Brian dedica seccion completa a "common LLM footgun" con ejemplo (head :ok = blank page). Pareto prescribe sin explicar consecuencias. |
| PH-02 | Separacion publicos: README vende, CLAUDE.md construye | reflection | Brian: README 27 lineas (fork-me) + CLAUDE.md 214. Pareto: README 295 mezcla venta + tech. |
| PH-03 | Monolitico vs distribuido en docs AI | reflection | Brian todo en CLAUDE.md (facil fork). Pareto modular (facil mantener). Trade-off sin ganador. |
| PH-04 | Off-site docs vs DAC inline | reflection | Brian linkea afuera (buildermethods.com). Pareto todo on-repo. |
| PH-05 | "Blank slate with strong opinions" vs "batteries-included" | reflection | Decision de posicionamiento del template. |
| PH-06 | Brian no incluye Agent OS en build-new | reflection | El creador de AOS no lo incluye en su template publico. |

#### docs (3 hallazgos)

| ID | Hallazgo | Severity | Description corta |
|---|---|---|---|
| DO-01 | Deployment guide prescriptivo step-by-step por hosting | should-adopt | Brian: hatchbox-deployment-guide.md 100+ lineas con campos UI exactos. Pareto generico. |
| DO-02 | Date-based versioning YYYY.MM.DD vs semver | nice-to-have | Calendar versioning refleja "template vivo". Cosmetico. |
| DO-03 | ADR density: minimalista (1) vs exhaustivo (95) | reflection | Filosofia diferente, sin ganador. |

#### standard (8 hallazgos)

| ID | Hallazgo | Severity | Description corta |
|---|---|---|---|
| ST-01 | llms.txt convention en triada con robots + sitemap | must-adopt | AI crawlers consumen /public/llms.txt sin renderizar JS. Confirmado en 3 agentes. |
| ST-02 | Mandatory metadata enforcement (no exceptions) | must-adopt | Brian: TODOS los pages con 4 atributos + length limits. Pareto: per-route opt-in. |
| ST-03 | Generator markers bm-*:start/end para regen | should-adopt | Markers HTML permiten skill regenerar seccion sin tocar custom externo. |
| ST-04 | Design system live route /admin/design-system | should-adopt | Route en vivo renderiza tokens/componentes con feedback instantaneo. |
| ST-05 | Verificacion workflow documentado | nice-to-have | Brian documenta "implement + test + verify + screenshot" explicito. |
| ST-06 | Permissividad controlada en design system | nice-to-have | Brian invita extension; Pareto prescribe ("never custom"). |
| ST-07 | Semantic HTML base styling (h1-h6 auto sin utilities) | should-adopt | Reduce className noise en content-heavy pages. |
| ST-08 | CSS @layer components para .btn/.form-control/.badge | should-adopt | Complementa CVA para reducir verbosity. |

#### code-pattern (12 hallazgos)

| ID | Hallazgo | Severity | Description corta |
|---|---|---|---|
| CP-01 | Per-worktree DB isolation auto-sufijada por path | must-adopt | Pareto multi-worktree comparte slot 0 = schema contention. |
| CP-02 | Declarative auth skip (allow_unauthenticated macro) | nice-to-have | Mas DRY y self-documenting que lista de rutas. |
| CP-03 | Parameter logging sanitizer (PII redactada) | should-adopt | Pareto logError() puede loguear user inputs sensibles. |
| CP-04 | SSR smoke test (render + POST + assert head tags HTML) | must-adopt | Pareto no valida SSR drift de metadata. |
| CP-05 | Rate limiting declarativo auth endpoints (10 req / 3 min) | should-adopt | Pareto: brute-force auth sin limites explicitos. |
| CP-06 | CurrentAttributes global session context | skip:stack | Rails-only. Pareto usa React Context apropiadamente. |
| CP-07 | Session model + bcrypt | skip:stack | Pareto usa Supabase Auth managed (mejor). |
| CP-08 | Inertia response rules (head :ok footgun) | skip:stack | Inertia-specific. Next.js no tiene el footgun. |
| CP-09 | Inertia SSR toggle via ENV | skip:stack | Next.js SSR siempre activo. |
| CP-10 | Type-safe PageProps<T> generic end-to-end | should-adopt | Pareto: hooks tipados pero RPC shapes no unificados. |
| CP-11 | AppShell/AuthShell compound components | nice-to-have | Pareto usa route groups (mas declarativo). Ambos validos. |
| CP-12 | Password validation max(72) + whitespace | nice-to-have | Pareto YA tiene esto en packages/validators. |

#### ui-ux (6 hallazgos)

| ID | Hallazgo | Severity | Description corta |
|---|---|---|---|
| UI-01 | Tailwind v4 + @theme directive CSS-first | should-adopt | Pareto YA en v4 pero programmatic (tokens.ts). Comparar approaches. |
| UI-02 | Theme switching custom (applyTheme + useTheme) | should-adopt | Pareto probable usa next-themes. Documentar decision. |
| UI-03 | Button CVA minimal vs verbose | nice-to-have | Trade-off de paleta. |
| UI-04 | Data table completo | skip:ya-tenemos | Pareto adelante. |
| UI-05 | Inertia useForm vs react-hook-form + Zod | skip:stack | Incompatible. |
| UI-06 | Modal/Sheet decision tree | skip:ya-tenemos | Pareto adelante (standard maduro). |

#### design-system (6 hallazgos)

| ID | Hallazgo | Severity | Description corta |
|---|---|---|---|
| DS-01 | Semantic HTML base styling via @layer base | must-adopt | h1-h6 auto-estilizados. Reduce className noise. Complementa ST-07. |
| DS-02 | Typography responsive sin utilities (CSS clamp) | should-adopt | Font scaling mas mantenible para editorial. |
| DS-03 | Color system puro oklch | nice-to-have | Pareto adelante (100% oklch). Build-new mezcla. |
| DS-04 | Folder structure app/javascript vs app/frontend | skip:stack | Stack-bound (Inertia + Vite). |
| DS-05 | Path alias @/* consistency | nice-to-have | Ambos lo tienen. Solo documentar. |
| DS-06 | Component naming PascalCase | skip:ya-tenemos | Ambos alineados. |

#### security (4 hallazgos)

| ID | Hallazgo | Severity | Description corta |
|---|---|---|---|
| SE-01 | Security scanning en CI (CodeQL / npm audit / Snyk) | must-adopt | GAP CRITICO. Pareto cero security scanning en web-ci.yml. |
| SE-02 | Parameter logging sanitizer (PII en logs) | should-adopt | Mismo hallazgo que CP-03 desde angulo de seguridad. |
| SE-03 | .worktreeinclude para .env + credentials | skip:ya-tenemos | Pareto lo tiene. |
| SE-04 | CSP initializer template | nice-to-have | Vercel maneja CSP. Bajo ROI actual. |

#### ci-cd (6 hallazgos)

| ID | Hallazgo | Severity | Description corta |
|---|---|---|---|
| CI-01 | CI paralelo: 5 jobs separados | should-adopt | Pareto monolitico secuencial. |
| CI-02 | System tests con Chrome headless + screenshot artifact on failure | should-adopt | Pareto vitest solo unit. Agregar Playwright + artifacts. |
| CI-03 | Vitest parallel workers (--pool=threads) | should-adopt | Trivial: agregar flag para CI speedup. |
| CI-04 | Conductor.json (parallel workspaces) | reflection | Pareto worktrees mas portable. |
| CI-05 | Procfile.dev / Procfile.ssr (foreman) | skip:stack | Pareto usa turbo. |
| CI-06 | Mobile CI matrix | skip:stack | Inverso: build-new carece de mobile. |

#### onboarding-fork (8 hallazgos)

| ID | Hallazgo | Severity | Description corta |
|---|---|---|---|
| OF-01 | bin/setup idempotente | nice-to-have | Pareto adelante (scripts/dev-start.sh mas elaborado). |
| OF-02 | bin/dev cascade detector (overmind > hivemind > foreman) | nice-to-have | Trade-off opinion vs flexibilidad. |
| OF-03 | Email preview local (letter_opener_web) | nice-to-have | Patron transferible con @react-email/render. |
| OF-04 | .env.example | skip:ya-tenemos | Pareto adelante. |
| OF-05 | Fork guide + automation | skip:ya-tenemos | Pareto adelante (create-project.sh). |
| OF-06 | Operations SOP (7 docs vs 1) | skip:ya-tenemos | Pareto adelante. |
| OF-07 | Hatchbox deployment guide prescriptivo | nice-to-have | Patron transferible: vercel-deployment.md detallado. |
| OF-08 | Pre-commit hooks (husky) | skip:ya-tenemos | Pareto adelante. |

### Skip list con razones

**skip:stack-incompatible (7):** Rails session + bcrypt, Inertia response rules, Inertia SSR toggle, CurrentAttributes global, Procfile foreman, mobile CI inverso, Inertia useForm, folder structure app/javascript split, backend layer hierarchy Rails-monolithic, Rubocop omakase preset.

**skip:ya-tenemos (13):** CVA en shadcn, data table maduro, modal/sheet decision tree, .worktreeinclude, .env.example, fork guide + automation, operations SOP, pre-commit hooks, knip dead code, password validation max(72), component naming PascalCase, realtime by default, entity-hook SSOT, response shaping tiers.

### Reflection items (no son accion)

- **PH-02 README estructura:** ¿Pareto deberia dividir README en marketing pitch (one-liner + features) vs developer guide?
- **PH-03 monolitico vs distribuido:** ¿que prefiere el forker, 1 CLAUDE.md grande o ecosystem modular?
- **PH-04 off-site docs:** ¿Pareto deberia tener landing page de docs para forkers?
- **PH-05 blank slate vs batteries-included:** decision de posicionamiento.
- **PH-06 Brian no incluye Agent OS:** que dice sobre adoption de AOS en templates de terceros.
- **CI-04 Conductor.json:** ¿vale documentar como alternativa para equipos que ya usan Conductor?
- **DO-03 ADR density:** ¿Pareto deberia tener modo "fork-light" sin ADRs heredados?

---

## PARTE B: Propuestas de cambios a Pareto

### B.1 Standards (Agent E)

12 CREATE nuevo + 6 EDIT existente + 2 KEEP (ya cubierto) + 1 MERGE.

| Accion | Standard | Hallazgo | Path propuesto | Effort | Value |
|---|---|---|---|---|---|
| CREATE | Security scanning gates en CI | SE-01 | `agent-os/standards/global/ci-security-scanning.md` | M | H |
| CREATE | Mandatory page metadata enforcement | ST-02 | `agent-os/standards/frontend/mandatory-page-metadata.md` | S | H |
| CREATE | Per-worktree Supabase isolation | CP-01 | `agent-os/standards/supabase/worktree-db-isolation.md` | M | H |
| CREATE | Semantic HTML base styling via @layer base | DS-01 / ST-07 | `agent-os/standards/frontend/semantic-html-base-styling.md` | M | H |
| CREATE | Parameter logging sanitization | CP-03 / SE-02 | `agent-os/standards/global/logging-parameter-sanitizer.md` | S | H |
| CREATE | Generator markers for regenerable sections | ST-03 | `agent-os/standards/global/regenerable-section-markers.md` | S | H |
| CREATE | Design system live route pattern | ST-04 | `agent-os/standards/frontend/admin-design-system-route.md` | S | H |
| CREATE | CI parallel jobs architecture | CI-01 | `agent-os/standards/global/ci-parallel-architecture.md` | M | H |
| CREATE | Bare @layer components for utilities | ST-08 | `agent-os/standards/frontend/tailwind-layer-components.md` | S | M |
| CREATE | Footgun pedagogy doctrine | PH-01 | `agent-os/standards/global/footgun-documentation.md` | S | M |
| CREATE | Verification workflow checklist | ST-05 | `agent-os/standards/global/feature-verification-workflow.md` | S | M |
| CREATE | Hatchbox-style deployment guide template | OF-07 / DO-01 | `agent-os/standards/global/deployment-guide-template.md` | S | M |
| EDIT | Testing strategy: agregar tier SSR smoke test | CP-04 | `agent-os/standards/global/testing-strategy.md` | M | H |
| EDIT | Frontend design-first workflow: mencionar live route | ST-04 | `agent-os/standards/frontend/design-first-workflow.md` | XS | M |
| EDIT | Admin UI patterns: agregar live design system | ST-04 | `agent-os/standards/frontend/admin-ui-patterns.md` | XS | M |
| EDIT | Rate limiting tiers: verificar auth endpoints | CP-05 | `agent-os/standards/global/rate-limiting-tiers.md` | XS | M |
| EDIT | Logging strategy: incorporar sanitization | CP-03 / SE-02 | `agent-os/standards/global/logging-observability.md` | XS | M |
| EDIT | Response envelope: nota sobre SSR validation | CP-04 | `agent-os/standards/supabase/response-envelope.md` | XS | L |
| KEEP | llms.txt convention | ST-01 | `agent-os/standards/frontend/ai-seo-aeo-basics.md` | - | - (ya cubierto) |
| KEEP | CVA / shadcn / modal-sheet / data table | skip:ya-tenemos | varios | - | - |
| MERGE | Footgun + Verification + Markers en CLAUDE.md doctrine | PH-01 + ST-03 + ST-05 | CLAUDE.md nueva seccion (no standard) | S | M |

**Detalle completo:** `/tmp/build-new-analysis-out/agent-E.md` (143 lineas, preservado al final).

### B.2 Skills/Agents/Rules (Agent F)

7 NEW + 4 EDIT + 1 PROMOTE + 1 KEEP.

| Accion | Tipo | Nombre/Path | Hallazgo | Nivel | Effort | Value | Comando ejecucion |
|---|---|---|---|---|---|---|---|
| NEW | skill | `llms-txt-sync` | ST-01 | project | XS | H | `/create-artifact` -> `/skill-creator` |
| NEW | skill | `security-scanning-setup` | SE-01 | project | M | H | `/create-artifact` |
| NEW | skill | `ssr-test-generator` | CP-04 | project | M | H | `/create-artifact` |
| NEW | rule | `mandatory-page-metadata.md` | ST-02 | project | S | H | edit directo en `.claude/rules/` |
| NEW | rule | `log-sanitization.md` | CP-03 / SE-02 | project | S | H | edit directo |
| NEW | standard | `semantic-html-styling.md` | DS-01 / ST-07 | project | M | H | `/create-agentos-standard` |
| NEW | standard | `worktree-db-isolation.md` | CP-01 | project | M | H | `/create-agentos-standard` |
| EDIT | skill | `/template-readiness` (agregar checks llms.txt + security + metadata) | ST-01 + SE-01 + ST-02 | user | S | H | edit manual |
| EDIT | skill | `/ship-feature` (agregar SSR test gate) | CP-04 | user | S | H | edit manual |
| EDIT | skill | `/polish-template` (subseccion Design System cluster) | DS-01 + DS-02 + ST-04 + ST-08 | user | M | H | edit manual |
| EDIT | skill | `/suggest-smoke-test` (extender post-SSR validation) | CP-04 | user | XS | M | edit manual |
| PROMOTE | rule | `suggest-smoke-test.md` project -> user-level | - | user | XS | M | mover archivo |
| KEEP | rule | `logging-enforcement.md` (linkar nueva log-sanitization) | CP-03 | project | - | - | - |

**Detalle completo:** `/tmp/build-new-analysis-out/agent-F.md` (149 lineas).

### B.3 CLAUDE.md / MEMORY (Agent G)

4 NEW MEMORY + 2 EDIT (con cuidado por cap 200 lineas en CLAUDE.md, que YA esta en 203).

| Accion | Archivo | Nivel | Hallazgo | Diff conceptual | Effort | Value |
|---|---|---|---|---|---|---|
| NEW MEMORY | `memory/mandatory-metadata-seo.md` | project (auto-memory) | ST-02, CP-04 | Atributos required (title/description/og:*), CI gate, SSR validation pattern | XS | H |
| NEW MEMORY | `memory/footgun-pedagogy.md` | project | PH-01, ST-03, ST-05 | Patron "footgun primero, solucion despues". Ejemplos: head :ok blank, RLS INSERT/UPDATE | S | H |
| NEW MEMORY | `memory/log-sanitization-strategy.md` | project | CP-03, SE-02 | Lista de campos a redactar + implementacion en lib/logging/sanitizer.ts | M | H |
| NEW MEMORY | `memory/build-new-vs-pareto-philosophy.md` | project | PH-02, PH-03, PH-05, PH-06 | Consolidacion filosofica: dim por dim donde cada uno gana | S | M |
| EDIT | `MEMORY.md` (project) | project | ST-01 + ST-02 + CP-03 + CP-04 | Agregar tabla "Top 3 must-adopt from Phase 3" con links a memory files | XS | H |
| EDIT | `CLAUDE.md` (project) Key Conventions | project | ST-01 | +1 line: pointer a llms.txt convention en seccion Key Conventions | XS | H |
| EDIT | `CLAUDE.md` (project) Security Rules | project | PH-01 | inline ref "Known footgun: ... full context: MEMORY.md > footgun-pedagogy" | XS | M |
| AUTO-SYNC | `AGENTS.md` | project | post-edit CLAUDE.md | run `/agents-md sync` | - | - |
| NO ACTION | `GLOSSARY.md` | - | - | vocabulario no cambia | - | - |
| NO ACTION | `CLAUDE.md` user-level | user | - | hallazgos son project-scoped | - | - |

**Aviso de tamano (auto-health rule J):**
- `CLAUDE.md` project: 203 lineas / 200 hard cap (YA over by 3). Las 2 lineas adicionales propuestas lo subirian a 205. Decision: aceptar 205 trade-off por valor de must-adopt items, O mover 5 lineas de deadweight a rules/ para volver a <=200.
- `MEMORY.md` project: 16 lineas / 200 cap (mucho espacio libre).

**Detalle completo:** `/tmp/build-new-analysis-out/agent-G.md` (151 lineas).

---

## PARTE C: Roadmap top 5 (mayor ROI)

Ordenados por **value / effort + criticidad**. Cada item incluye comando concreto para ejecutar.

### 1. Security scanning en CI (SE-01) [must-adopt critical]

**Por que primero:** GAP CRITICO. Pareto template forkable sin scanning es riesgo reputacional. CodeQL es gratis para repos publicos.

**Que hacer:** agregar job `security` a `.github/workflows/web-ci.yml` con CodeQL action + `npm audit --production`. Opcional: agregar Snyk si team tiene cuenta.

**Comandos:**
```
/create-artifact          # crear skill security-scanning-setup
/create-agentos-standard  # crear standard global/ci-security-scanning.md
edit manual .github/workflows/web-ci.yml para agregar job
```

**Effort:** M (1-2 dias incluyendo standard + skill + workflow edit).

### 2. llms.txt + mandatory metadata (ST-01 + ST-02) [must-adopt cluster SEO]

**Por que segundo:** confirmado en 3 agentes (alta confianza), trivial implementation, alto valor SEO/AI discovery. Mandatory metadata es complemento natural.

**Que hacer:** crear `apps/web/app/llms.txt/route.ts` que genere el archivo dinamicamente desde sitemap + nueva rule project que detecta pages sin `export const metadata`.

**Comandos:**
```
/create-artifact          # crear skill llms-txt-sync
edit manual .claude/rules/mandatory-page-metadata.md
edit MEMORY.md +1 pointer line
edit CLAUDE.md +1 line en Key Conventions
```

**Effort:** S total (XS + S).

### 3. Per-worktree Supabase isolation (CP-01) [must-adopt]

**Por que tercero:** Pareto usa worktrees intensivamente; multiples agents en paralelo compartiendo slot 0 = schema contention real (cuando un agent corre migration mientras otro lee). Build-new ya tiene solucion para Postgres vanilla; transferible a Supabase local.

**Que hacer:** documentar standard + actualizar `scripts/dev-start.sh` para auto-detectar worktree y asignar puerto/project distinto, O usar env var override en supabase client selection.

**Comandos:**
```
/create-agentos-standard   # crear supabase/worktree-db-isolation.md
/record-decision           # ADR nuevo: "Per-Worktree Database Isolation"
edit scripts/dev-start.sh o crear scripts/dev-start-worktree.sh
```

**Effort:** M (requiere decision de approach: env var vs project-per-worktree).

### 4. SSR smoke test + parameter logging sanitizer (CP-04 + CP-03) [must-adopt + should-adopt cluster]

**Por que cuarto:** complemento natural de ST-02 (metadata) y SE-01 (security CI). Logica: si invertimos en mandatory metadata, debemos validar que realmente llega al HTML; y si invertimos en security CI, debemos cerrar el hueco de PII en logs.

**Que hacer:**
- **SSR smoke test:** nuevo test en `apps/web/tests/integration/ssr-metadata.test.ts` que arranca Next.js, hace GET a 3 rutas publicas, valida head tags.
- **Log sanitizer:** crear `apps/web/lib/logging/sanitizer.ts` que envuelve logError/logAudit, redactando passw/email/token/secret/_key/cvv/ssn/otp.

**Comandos:**
```
/create-artifact            # skill ssr-test-generator
edit manual apps/web/lib/logging/sanitizer.ts
edit manual ADR-0022 (PostHog observability) para documentar campos redactados
```

**Effort:** M (combinado).

### 5. Footgun pedagogy + design system live route (PH-01 + ST-04) [should-adopt cluster pedagogy + DX]

**Por que quinto:** estos son polish de developer experience mas que gaps criticos. Footgun pedagogy mejora claridad de CLAUDE.md (sin agregar lineas: usa inline references a MEMORY.md). Live design system route reemplaza overhead de Storybook con feedback instantaneo.

**Que hacer:**
- **Footgun pedagogy:** agregar memory file `footgun-pedagogy.md` + inline ref en CLAUDE.md Security Rules (sin agregar lineas, reemplazo).
- **Live design system route:** crear `apps/web/app/(app)/admin/design-system/page.tsx` que renderiza grid de componentes + tokens en vivo.

**Comandos:**
```
edit manual ~/.claude/projects/-Users-juancamilovasquezardila-code-pareto/memory/footgun-pedagogy.md
edit manual CLAUDE.md (inline reference, no agregar lineas)
crear apps/web/app/(app)/admin/design-system/page.tsx (usar ui-builder agent)
```

**Effort:** S total.

### Roadmap visual (orden recomendado)

```
Semana 1 (must-adopt criticos):
  - SE-01: Security scanning en CI
  - ST-01 + ST-02: llms.txt + mandatory metadata cluster

Semana 2 (must-adopt cluster dev infra):
  - CP-01: Per-worktree DB isolation (incluye ADR)
  - CP-04 + CP-03: SSR smoke test + log sanitizer

Semana 3+ (should-adopt polish):
  - PH-01 + ST-04: footgun pedagogy + design system live route
  - CI-01 + CI-02 + CI-03: CI paralelizacion + system tests + vitest parallel
  - ST-03 + ST-08: generator markers + @layer components

Roadmap items (reflection, decision de producto):
  - PH-02: dividir README en marketing vs developer
  - PH-05: posicionamiento blank-slate vs batteries-included
  - DO-03: modo fork-light sin ADRs heredados
```

---

## Appendix A: Stack comparison

| Dimension | build-new (Brian Casel) | Pareto |
|---|---|---|
| Framework backend | Rails 8 | Next.js 16 (App Router) |
| Framework frontend | React 19 via Inertia.js | React 19 (RSC + Client Components) |
| Database | PostgreSQL vanilla | Supabase Postgres |
| Auth | bcrypt + session model custom | Supabase Auth managed |
| Job queue | Solid Queue (DB-backed) | pg_cron + Supabase Edge Functions |
| Cache | Solid Cache (DB-backed) | Redis opcional / Next.js cache |
| Realtime | Solid Cable (DB-backed) | Supabase Realtime |
| Bundler | Vite via vite-plugin-ruby | Turbopack (Next.js) |
| Styling | Tailwind v4 CSS-first | Tailwind v4 programmatic (tokens.ts) |
| Components | shadcn/Radix + CVA | shadcn/Radix + CVA |
| Mobile | absent | Expo / React Native (apps/mobile) |
| Monorepo | NO (single-app) | YES (Turborepo + pnpm) |
| Standards/AOS | NO Agent OS | YES (195 standards, 95 ADRs, 51 agents) |
| Lifecycle docs | CLAUDE.md + 1 deployment guide | CLAUDE.md + DAC (440 docs) + MEMORY + AGENTS + CONTEXT |
| CHANGELOG | date-based YYYY.MM.DD | semver |
| Test stack | Minitest + Capybara | Vitest + Playwright (parcial) |
| CI jobs | 5 paralelos (security/lint/typecheck/test/system) | 1 monolitico web-ci + 4 mobile |
| Onboarding | bin/setup + bin/dev (4 comandos manual) | scripts/dev-start.sh + scripts/create-project.sh (auto + fork-guide) |
| Crawler discovery | sitemap.xml + robots.txt + llms.txt | sitemap dinamico + robots.ts (sin llms.txt) |

## Appendix B: Patrones literales de build-new (citas)

### B.1 Per-worktree DB isolation (`config/database.yml`)

```yaml
worktree_db_suffix =
  if File.file?(File.join(app_root, ".git"))
    "_#{File.basename(app_root).gsub(/[^a-z0-9_]/i, "_").downcase}"
  else
    ""
  end
```

Aplicacion para Pareto: en `supabase/config.toml` por slot o env var override `SUPABASE_PROJECT_SUFFIX` calculado dinamicamente del path del worktree en `scripts/dev-start.sh`.

### B.2 llms.txt template (`public/llms.txt`)

```
# App Name

> One-sentence description...

This file follows the llms.txt convention (https://llmstxt.org).

## Main pages

- [Home](https://example.com/): Landing page and entry point.

## About

(Add pages as created)

## Product

(Add pages as created)

## Resources

(Add pages as created)
```

### B.3 Mandatory metadata (de CLAUDE.md de Brian)

```tsx
<Head title="Pricing">
  <meta name="description" content="Plans..." />
  <meta property="og:title" content="Pricing" />
  <meta property="og:description" content="Plans..." />
</Head>
```

Reglas Brian: title <60 chars, description 120-160 chars, todos los pages, sin excepciones.

### B.4 SSR smoke test (`test/integration/ssr_smoke_test.rb`)

```ruby
class SsrSmokeTest < ActiveSupport::TestCase
  PORT = 13714
  SSR_BUNDLE = Rails.root.join("public/vite-ssr/ssr.js")

  test "SSR pipeline renders a known page with real markup and head tags" do
    result = render_page("Home")
    assert_kind_of String, result["body"]
    refute_empty result["body"], "SSR returned an empty body"
    assert_includes result["body"], "Hello world"
    head = Array(result["head"]).join
    assert_includes head, "<title", "Expected SSR head to include a <title> tag"
  end
end
```

Equivalente Pareto: test en Playwright o `next dev` + fetch + DOM parse. Validar `<title>` + `<meta property="og:title">`.

### B.5 Parameter logging filter (`config/initializers/filter_parameter_logging.rb`)

```ruby
Rails.application.config.filter_parameters += [
  :passw, :email, :secret, :token, :_key,
  :crypt, :salt, :certificate, :otp, :ssn, :cvv, :cvc
]
```

Equivalente Pareto: `apps/web/lib/logging/sanitizer.ts` que envuelve `logError/logAudit/logIntegration` con regex match de keys sensibles.

### B.6 Footgun pedagogy (estilo de CLAUDE.md de Brian)

```markdown
## Inertia controller response rules (common LLM footgun)

NEVER use `head :ok` or `render json:` from controller actions called by Inertia's
frontend router. Inertia expects either a redirect or an Inertia page render.

`head :ok` causes a blank page (no X-Inertia header).

Pattern for mutations:
  if record.save
    redirect_to records_path, notice: "Saved."
  else
    redirect_back(fallback_location: records_path,
                  inertia: { errors: record.errors.to_hash(true).transform_values(&:first) })
  end
```

Patron transferible a Pareto: agregar seccion "Known footguns" en CLAUDE.md con 2-3 entries por dominio (auth, db, mobile). Cada entry: problema concreto + ejemplo + solucion.

### B.7 Generator markers para regen non-destructiva

```css
/* bm-design-system:start */
@theme {
  --color-primary: oklch(...);
  /* ... */
}
/* bm-design-system:end */

/* Custom overrides (NOT regenerable, queda intacto) */
.my-custom-class { ... }
```

Patron transferible: cualquier seccion de CLAUDE.md, ADR template, capability inventory que pueda regenerarse por una skill (`/regenerate-design-system`, `/regenerate-adr-headers`).

---

## Cierre

Este reporte es **decision support, no execution**. No se modifico ningun archivo de Pareto excepto la creacion de este documento. Cada propuesta de PARTE B incluye comando concreto para ejecutar cuando el usuario decida.

Para arrancar implementacion, recomendacion concreta:

1. Leer este reporte completo.
2. Decidir cuales propuestas adoptar (sugerencia: comenzar por Roadmap items 1-2, ambos must-adopt con cluster claro).
3. Para cada adopcion, invocar el comando sugerido (`/create-agentos-standard`, `/create-artifact`, `/record-decision`).
4. Opcional: correr `/triage` o `/to-issues` con este reporte como input para abrir Linear tickets de cada item.

**Archivos intermedios disponibles (cleanup posterior):**
- `/tmp/build-new-analysis-out/synthesis.md` (48 hallazgos consolidados)
- `/tmp/build-new-analysis-out/agent-A.md` (philosophy/docs)
- `/tmp/build-new-analysis-out/agent-B.md` (code patterns)
- `/tmp/build-new-analysis-out/agent-C.md` (UI/UX)
- `/tmp/build-new-analysis-out/agent-D.md` (security/CI/onboarding)
- `/tmp/build-new-analysis-out/agent-E.md` (audit standards)
- `/tmp/build-new-analysis-out/agent-F.md` (audit skills/agents/rules)
- `/tmp/build-new-analysis-out/agent-G.md` (audit CLAUDE.md/MEMORY)

Estos archivos seran limpiados al finalizar el plan. Si queres preservarlos, copialos a `docs/research/2026-05-23-build-new-raw-outputs/` antes del cleanup.
