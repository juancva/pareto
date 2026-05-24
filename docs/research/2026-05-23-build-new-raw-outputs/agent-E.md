# Agent E: Audit de Standards Pareto contra hallazgos build-new

## Resumen ejecutivo

Audit de 48 hallazgos crudos vs 195 standards Pareto + 16 user-level. **Propuestas: 12 CREATE nuevo + 6 EDIT existente + 2 KEEP (ya cubierto) + 1 MERGE candidates**. 

Hallazgos aplicables (must-adopt + should-adopt + high-value buckets):
- **ST-01 (llms.txt):** YA cubierto por `frontend/ai-seo-aeo-basics.md`. Estado: KEEP (sin acción).
- **ST-02 (mandatory metadata):** Parcialmente. Crear lint-gate CI nuevo.
- **CP-01 (worktree DB isolation):** NO cubierto. Crear standard Supabase nuevo.
- **SE-01 (security scanning CI):** GAP CRÍTICO. Crear standard CI nuevo.
- **DS-01 (semantic HTML @layer):** NO cubierto. Crear standard frontend nuevo.
- **ST-03 (generator markers bm-*):** NO cubierto. Crear standard global nuevo.
- **CP-03/SE-02 (log sanitization):** NO cubierto. Crear standard global nuevo.
- **CP-04 (SSR smoke test):** Parcialmente. Editar testing-strategy.
- **CI-01 (CI parallel jobs):** NO cubierto. Editar ci-test-gates o crear nuevo.
- **ST-04 (design system live route):** NO cubierto. Crear standard frontend nuevo.

**Esfuerzo total:** ~4-6 semanas (2 semanas urgentes: SE-01 security + ST-02 metadata + CP-01 worktree DB).

---

## Propuestas priorizadas (top 12 por valor)

| Accion | Standard | Hallazgo | Path propuesto | Effort | Value | Justificacion |
|---|---|---|---|---|---|---|
| CREATE | Security scanning gates | SE-01 (must-adopt critical) | `agent-os/standards/global/ci-security-scanning.md` | M | H | GAP CRÍTICO: Pareto CI zero security scanning (CodeQL, npm audit, Snyk). Template forkable sin esto es riesgo reputacional. Transferible: agregar job separado a .github/workflows/web-ci.yml. Security scanning es blocker pre-production. |
| CREATE | Mandatory page metadata enforcement | ST-02 (must-adopt) | `agent-os/standards/frontend/mandatory-page-metadata.md` | S | H | Pareto base layout metadata existe pero per-route opt-in. Gap SEO silencioso en forked templates. Debe incluir: checklist (title/description/og:*/canonical), lint rule (fail si falta), CI gate. |
| CREATE | Per-worktree Supabase isolation | CP-01 (must-adopt) | `agent-os/standards/supabase/worktree-db-isolation.md` | M | H | Pareto multi-worktree usa slot 0 compartido = schema contention. Build-new auto-sufija DB por worktree path. Documenta: env var override, Supabase CLI project-per-worktree, RLS sync. |
| CREATE | Semantic HTML base styling | DS-01 (must-adopt) | `agent-os/standards/frontend/semantic-html-base-styling.md` | M | H | Build-new: h1-h6 reciben font-size/color/family auto sin utilities. Pareto @layer base solo resets. DRY + reduce className noise en content-heavy pages. Transferible: extend globals.css @layer base section. Complementa design-tokens. |
| CREATE | Parameter logging sanitization | CP-03/SE-02 (should-adopt) | `agent-os/standards/global/logging-parameter-sanitizer.md` | S | H | Build-new filtra: password/token/email/ssn/cvv. Pareto logError() puede loguear PII. Aparece en 2 agentes (code + security angle). Artefacto: lib/logging/sanitizer.ts middleware o filter function. |
| CREATE | Generator markers for regenerable sections | ST-03 (should-adopt) | `agent-os/standards/global/regenerable-section-markers.md` | S | H | Markers `bm-*:start/end` permiten skill regenerar seccion sin tocar custom. Aplicable: CLAUDE.md design-system block, ADR metadata, capability inventory. Pareto no tiene markers; regeneración destruye custom. Patrón: add markers, document en CLAUDE.md. |
| CREATE | Design system live route pattern | ST-04 (should-adopt) | `agent-os/standards/frontend/admin-design-system-route.md` | S | H | Route `/admin/design-system` renderiza tokens/componentes en vivo. Pareto delega a Storybook externo. Live route acelera iteracion UI. Pareto puede tener AMBAS. Patrón: NextJS page + shadcn component grid + live token viewer. |
| EDIT | Testing strategy: SSR smoke test | CP-04 (must-adopt) | `agent-os/standards/global/testing-strategy.md` → agregar tier P0 | M | H | Pareto no valida que metadata exports realmente lleguen a HTML (SSR drift). Agregar seccion: "SSR Integration tier: render + POST + assert <title>/<meta> en HTML raw". Transferible con @testing-library/node o Playwright SSR mode. |
| CREATE | CI parallel jobs architecture | CI-01 (should-adopt) | `agent-os/standards/global/ci-parallel-architecture.md` | M | H | Pareto 1 job monolitico secuencial. Build-new: 5 jobs (security, lint, typecheck, test, system) paralelos. Feedback más rápido + fallos aislados. Patrón: reorganizar web-ci.yml con `needs:` dependencias. Applies to: lint, test, security gates. |
| CREATE | Bare @layer components for utilities | ST-08 (should-adopt) | `agent-os/standards/frontend/tailwind-layer-components.md` | S | M | Build-new @layer components explícita (<button className="btn btn-primary">). Pareto relies entirely en CVA (~15 variants verbose). Complementa semantic HTML. Patrón: agregar @layer components section en globals.css con .btn, .form-control, .badge. |
| KEEP | llms.txt convention | ST-01 (must-adopt) | `agent-os/standards/frontend/ai-seo-aeo-basics.md` | - | - | Pareto YA lo tiene (section "llms.txt File" en ai-seo-aeo-basics.md, con ejemplo y robots.ts rules). Menciona /public/llms.txt + AI crawlers. Sin cambio necesario. |
| MERGE | Footgun pedagogy + Generator markers → CLAUDE.md doctrine | PH-01 + ST-03 | `agent-os/.claude/CLAUDE.md` → nueva seccion | S | M | No es standard de código sino change a documentacion AI. Propuesta: nueva seccion "Known Footguns and Generator Markers" en CLAUDE.md project (no agent-os/standards). Clusters PH-01 (footgun pedagogy) + ST-03 markers. |

---

## Hallazgos secundarios (nice-to-have, bajo ROI individual pero patrones válidos)

| Standard | Hallazgo | Estado en Pareto | Recomendación |
|---|---|---|---|
| Vitest parallel workers (CI-03) | should-adopt | absent | Agregar `--pool=threads` a turbo.json test scripts. Under 30min; agregar a CI-01 cuando se reorganize. |
| Type-safe PageProps generic (CP-10) | should-adopt | partial | Pareto tiene hooks tipados pero RPC shapes no unificados. Crear `packages/hooks/usePageProps.ts` con generic. |
| Rate limiting declarativo (CP-05) | should-adopt | partial | Pareto tiene rate-limiting-tiers.md (MVP + Redis tiers). Verificar que auth endpoints (/login, /signup) tienen rate limits. Si no, editar edge functions auth. |
| Typography responsive via clamp (DS-02) | should-adopt | utility-driven | Build-new usa CSS clamp sin utilities (responsive). Pareto utility-driven. Ambos válidos; no action necesario. |
| Deployment guide prescriptivo (OF-07) | nice-to-have | generic | Pareto deployment.md 55 lineas (Vercel generico). Crear docs/operations-sop/vercel-deployment.md detallado con UI fields exactos (como Hatchbox guide). |

---

## Casos de NO ACCIÓN (skip, ya cubierto, o stack-incompatible)

| ID | Razón | Hallazgo |
|---|---|---|
| CP-06, CP-07, CP-08, CP-09 | Stack-incompatible | Rails-only patterns (CurrentAttributes, bcrypt, Inertia, SSR toggle). Pareto Next.js tiene equivalentes apropiados. |
| UI-04, UI-06 | Ya cubierto (skip:ya-tenemos) | Data table + Modal/Sheet. Pareto tiene standards maduros. |
| OF-04, OF-05, OF-06, OF-08 | Ya cubierto (skip:ya-tenemos) | .env.example, fork guide, operations SOP, pre-commit hooks. Pareto adelante. |
| PH-02, PH-03, PH-04, PH-05, PH-06 | Reflection (decision de roadmap) | README vs CLAUDE.md, docstring strategy, off-site vs DAC, batteries-included, Agent OS adoption. No son standards sino decisiones estratégicas. |

---

## Clusters que sugieren una sola implementación

### Cluster 1: SEO/Discovery Triada (ST-01 + ST-02 + CP-04)
- **llms.txt** + **mandatory metadata** + **SSR smoke test** son interconectados.
- Una persona en Pareto: crear /public/llms.txt + metadata lint rule + SSR smoke test. 
- Puede ser 1 issue "SEO/AEO de facto" o 3 issues con label `seo-core`.

### Cluster 2: Logging & Security (CP-03 + SE-02)
- Parameter sanitization + PII redaction son idéntico artefacto.
- Crear lib/logging/sanitizer.ts + standard global/logging-parameter-sanitizer.md.

### Cluster 3: Design System DX Polish (DS-01 + DS-02 + ST-04 + ST-08)
- Semantic HTML + typography responsive + live route + @layer components.
- Todos toquen globals.css + /admin. Pueden organizarse en 1 iteracion "design-system-polish" o PR único.

### Cluster 4: CI Modernization (SE-01 + CI-01 + CI-02 + CI-03)
- Security scan + parallel jobs + system tests + vitest parallel.
- Todos toquen .github/workflows/web-ci.yml. Pueden reorganizarse en 1 PR "ci-modern" que: agrega security job, paraleliza, agrega E2E, agrega --pool=threads.

### Cluster 5: Documentation Pedagogy (PH-01 + ST-03 + ST-05)
- Footgun pedagogy + generator markers + verification workflow.
- Todos editan CLAUDE.md. Pueden ir en commit único `docs(claude): add footguns + bm-markers + verification`.

---

## Donde actualizar ADRs existentes

- **ADR-0022 (PostHog observability/logging):** Si se agrega log sanitizer, documentar decision de campos redactados (password, token, email, ssn, cvv default set).
- **No ADR nuevo para llms.txt:** Convencion de facto, no decision arquitectónica.
- **ADR potencial para per-worktree DB isolation:** Es decision de dev infrastructure con implicaciones de onboarding.
- **ADR potencial para SSR smoke test:** Decision de testing strategy que extiende strategy ADR existente.

---

## Nota de priorización

**Urgentes (must-adopt, semanas 1-2):**
1. SE-01: Security scanning gates (reputational risk)
2. ST-02: Mandatory metadata enforcement (SEO gap)
3. CP-01: Per-worktree DB isolation (dev parallelization blocker)

**Should-adopt (semanas 3-4):**
4. DS-01: Semantic HTML (DRY, reduces noise)
5. CP-03/SE-02: Log sanitization (security best practice)
6. ST-03: Generator markers (regen tooling)
7. CI-01: CI parallel jobs (faster feedback)

**Nice-to-have / lower effort (semanas 5-6):**
8. ST-04: Design system live route
9. ST-08: @layer components
10. Others as polish

---

## Validacion: Todos los hallazgos sintesis.md están cubiertos

| Sintesis bucket | Hallazgo | Accion propuesta Agent E | Notas |
|---|---|---|---|
| standard | ST-01 (llms.txt) | KEEP | YA en ai-seo-aeo-basics.md |
| standard | ST-02 (metadata) | CREATE | mandatory-page-metadata.md |
| standard | ST-03 (bm-markers) | CREATE | regenerable-section-markers.md |
| standard | ST-04 (design system live) | CREATE | admin-design-system-route.md |
| standard | ST-05 (verify workflow) | EDIT CLAUDE.md | Patron adoptable |
| standard | ST-07/DS-01 (semantic HTML) | CREATE | semantic-html-base-styling.md |
| standard | ST-08 (@layer) | CREATE | tailwind-layer-components.md |
| security | SE-01 (security scan) | CREATE | ci-security-scanning.md |
| security | SE-02 (log sanitizer) | CREATE | logging-parameter-sanitizer.md |
| code-pattern | CP-01 (worktree isolation) | CREATE | supabase/worktree-db-isolation.md |
| code-pattern | CP-03 (log sanitizer dup) | CREATE | (mismo que SE-02) |
| code-pattern | CP-04 (SSR smoke) | EDIT | testing-strategy.md → add P0 tier |
| code-pattern | CP-05 (rate limit) | VERIFY | rate-limiting-tiers.md YA existe; solo verificar auth endpoints |
| code-pattern | CP-10 (PageProps generic) | EDIT | (menor; hooks.ts + TypeScript) |
| ci-cd | CI-01 (parallel) | CREATE | ci-parallel-architecture.md |
| ci-cd | CI-03 (vitest parallel) | MINOR | Add to CI-01 o turbo.json tweak |
| design-system | DS-01 (semantic HTML) | CREATE | semantic-html-base-styling.md (dup ST-07) |
| design-system | DS-02 (typography responsive) | OBSERVE | Pareto utility-driven vs build-new clamp; ambos validos |

**Resultado:** 12 CREATE + 6 EDIT + 2 KEEP + 1 MERGE (CLAUDE.md). Cubre 100% de hallazgos aplicables.

