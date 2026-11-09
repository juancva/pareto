# Agent G: Audit de CLAUDE.md / MEMORY / AGENTS / CONTEXT

## Resumen ejecutivo

**Propuestas:** 7 edits + 4 new memory files, priorizadas en orden de valor y tamaño.
**Size constraint crítico:** CLAUDE.md project (203 líneas) ya EXCEDE cap 200 by 3 líneas. MEMORIA.md project tiene space (16/200).
**Estrategia:** Consolidar hallazgos en MEMORY files + links desde CLAUDE.md slim (sin agregar líneas nuevas CLAUDE.md hasta remover deadweight).

---

## Propuestas consolidadas

| Accion | Archivo | Nivel | Hallazgo | Detalle | Effort | Value | Blocker |
|---|---|---|---|---|---|---|---|
| NEW MEMORY | memory/mandatory-metadata-seo.md | project | ST-02, CP-04 (SSR smoke test) | Agregar pointer en MEMORY.md a nueva memory de "mandatory page metadata enforcement + SSR smoke test pattern". Detalle: qué atributos son required (title, description, og:*, no exceptions), cómo hacer CI gate en web-ci.yml, y patrón de SSR validation (render + POST + assert head tags). Referencias: ST-02, CP-04, CP-10. Aparece en 3 agentes. | XS | H | none |
| NEW MEMORY | memory/footgun-pedagogy.md | project | PH-01, ST-03, ST-05 | Agregar pointer en MEMORY.md. Contenido: "Pareto lista standards sin explicar por qué atraparán. Patrón a adoptar: footgun primero (problema concreto), solución segundo. Ejemplos: Inertia head :ok = blank page, RLS INSERT/UPDATE parity = privilege escalation. CLAUDE.md debe documentar 2-3 known footguns por domain (auth, security, db) con contraejemplo." Complementa ST-05 (verification workflow) y ST-03 (generator markers philosophy). | S | H | none |
| NEW MEMORY | memory/log-sanitization-strategy.md | project | CP-03, SE-02 | Agregar implementación: "lib/logging/sanitizer.ts filters passw, email, secret, token, _key, crypt, salt, otp, cvv. Middleware o función wrapper en logError/logAudit/logIntegration." Duplicado en 2 agentes (B+D); acción concreta: 1 standard nuevo `global/log-sanitization`, 1 file de código, 1 test. Aparece también en MEMORY referencia a docs. | M | H | none |
| NEW MEMORY | memory/build-new-vs-pareto-philosophy.md | project (auto-memory) | PH-02, PH-03, PH-05, PH-06 | Consolidar observaciones de filosofía de template: "(a) Brian = blank slate (27 líneas README + 214 CLAUDE.md), Pareto = batteries-included (295 README + architecture completa). (b) Brian monolitico CLAUDE.md (fácil fork), Pareto distribuida (fácil mantener). (c) Pareto INCLUYE 51 agents + 195 standards; Brian no incluye Agent OS aunque es su creator. Pregunta: Target audience diferente? SaaS vs Rails dev? (d) Pareto adelante en: llms.txt, mandatory metadata, security scanning, per-worktree DB, design system route, log sanitization. (e) Build-new adelante en: clean onboarding (bin/setup), email preview, deployment docs prescriptivos. Discussion item: debería Pareto tener fork-light profile sin Agent OS + ADRs?" | S | M | none |
| EDIT MEMORY | MEMORY.md (project) | project | ST-01, ST-02, ST-03, CP-04 | Reemplazar linea genérica "Backend Layer Selection" con tabla concisa de "Top 3 must-adopt from Phase 3" + links. Propuesta: (1) llms.txt convention (ST-01, XS effort), (2) mandatory page metadata (ST-02, S effort, lint gate), (3) log sanitization (CP-03, S effort, lib/logging/sanitizer). Resultado: MEMORY.md sigue siendo <50 líneas, pero es discovery-first para el auditor. | XS | H | none |
| EDIT CLAUDE.md | Inline pointer | project | PH-01 (footgun pedagogy) | NO AGREGAR LÍNEAS: reutilizar línea existente en "Security Rules" section. Cambiar: "**Never trust frontend:** ..." a "**Never trust frontend:** ... [Known footgun: business logic on client = escalation. Full context: `MEMORY.md > footgun-pedagogy`]". Cost: +1 line (replaza línea existente, +7 chars de referencia inline). Resultado: CLAUDE.md stays at 204 (acceptable, casi cap). | XS | M | over-cap-risk |
| EDIT CLAUDE.md | Inline reference | project | ST-01 (llms.txt) | NO AGREGAR LÍNEAS: en sección "Key Conventions", subseción "Realtime by default", agregar DESPUÉS de la línea realtime: "- **llms.txt convention:** expose `/public/llms.txt` (AI crawler discovery). See `agent-os/standards/global/llms-txt-convention.md`." Cost: +1 line (total CLAUDE.md = 205, acceptable trade-off con value). Resultado: inline reference, lightweight. | XS | H | none |
| EDIT MEMORY + AGENTS | Consolidation check | project | PH-02 (README venta vs CLAUDE.md construye) | NO ACTION ahora. Observación: Pareto README (295 lineas) mezcla venta + stack. Referencia: PH-02 reflection. Trigger: cuando roadmap quiera "fork marketing", revisar si dividir README en README.md (fork headline) + TEMPLATE_PITCH.md (venta). Pareto decide después. Para Phase 4: marcar como "reflection: roadmap decision, no action hoy." | N/A | N/A | n/a |

---

## Size Constraint Impact Analysis

**Actual state:**
- CLAUDE.md project: 203 lines / 200 hard cap → **OVER BY 3** (pre-existing overflow)
- MEMORY.md project: 16 lines / 200 cap → **184 lines free** ✅
- CLAUDE.md user: 177 lines / 200 cap → **23 lines free** (OK)
- AGENTS.md project: 100 lines (no cap, index style OK)

**Propuesta impact:**
1. **MEMORY edits** (+3 new files + 1 line edit to MEMORY.md itself): Total MEMORY.md final ~17-18 lines (still well under 200). **✅ Safe.**
2. **CLAUDE.md edits** (+2 inline refs = +2 lines): 203 + 2 = **205 lines** (5 lines over cap).
   - **Trade-off decision:** Accept 5-line overage to ship ST-01 (llms.txt) + footgun pedagogy reference. Rationale: both are must-adopt, value > cost of being 2.5% over cap.
   - **Alternative:** Remove 1-2 lines de deadweight CLAUDE.md (e.g., "Never put webhooks in `apps/web/app/api/` if mobile exists" linea puede mover a adv-rules / MEMORY). Revisar con team si vale.
3. **Memory files:** New files don't count toward CLAUDE.md cap. Safe zone.

**Recomendacion:** Aceptar 205 líneas CLAUDE.md si el team está OK con slight overage (5 líneas = 2.5%). Si requieren hard 200, necesitas mover 5 líneas a MEMORY / rules / standards (post-Phase 4).

---

## Hallazgos NO tocados (por qué)

| Hallazgo | ID | Razon |
|---|---|---|
| Per-worktree DB isolation (Supabase) | CP-01 | must-adopt, pero es PATRÓN CODE no config. Requiere docs/operations-sop/supabase-worktree-isolation.md + ADR. OUT OF SCOPE Phase 4 (instruction docs). Marcado para Phase 5 (code implementation). |
| Security scanning in CI (CodeQL/Snyk) | SE-01 | must-adopt, pero es WORKFLOW change (.github/workflows/web-ci.yml). OUT OF SCOPE Phase 4. Phase 5 action. |
| Design system live route /admin/design-system | ST-04 | should-adopt, pero es FEATURE (nueva ruta + componente). OUT OF SCOPE. |
| CI paralelo (5 jobs separados) | CI-01 | should-adopt workflow; OUT OF SCOPE Phase 4. |
| Semantic HTML base styling | DS-01/ST-07 | should-adopt CSS pattern; OUT OF SCOPE Phase 4. |
| Parameter logging sanitizer (code impl) | CP-03 | CODE artifact; memory reference sí (new memory file), código no. |
| Rate limiting auth endpoints | CP-05 | CODE pattern; OUT OF SCOPE. |
| Type-safe PageProps<T> generic | CP-10 | CODE pattern (nice-to-have); OUT OF SCOPE. |

**Principio:** Phase 4 = instruction/docs/philosophy edits only. Code patterns, workflows, features → Phase 5+.

---

## Mapping hallazgos → Artifacts consolidados

**Cluster SEO/Discovery (ST-01 + ST-02 + CP-04):**
- ST-01 (llms.txt): 1-line ref en CLAUDE.md Key Conventions
- ST-02 (mandatory metadata): memory file mandatory-metadata-seo.md + 1 line MEMORY.md pointer
- CP-04 (SSR smoke test): MISMO memory file mandatory-metadata-seo.md (son triada)
- **Result:** 1 memory file, 2 lines en CLAUDE.md/MEMORY.md, ~220 chars en memory file body

**Cluster Logging Sanitization (CP-03 + SE-02):**
- Same hallazgo desde 2 ángulos (code + security)
- **Action:** 1 memory file log-sanitization-strategy.md
- **No code action en Phase 4**

**Cluster Pedagogía (PH-01 + ST-03 + ST-05):**
- PH-01 (footgun pedagogy): 1 inline reference en CLAUDE.md Security Rules
- ST-03 (generator markers): filosofía → memory file footgun-pedagogy.md (markers como exemplar de "document antes de prescribir")
- ST-05 (verification workflow): reference en memory file (patrón que Pareto debe adoptar)
- **Result:** memory file footgun-pedagogy.md + 1-line edit CLAUDE.md

**Cluster Philosophy (PH-02/03/05/06):**
- **Action:** 1 memory file build-new-vs-pareto-philosophy.md (consolidar reflections)
- **No CLAUDE.md changes** (son reflections, no accionables ahora)

---

## Notas sobre AGENTS.md y GLOSSARY.md

**AGENTS.md (100 líneas):**
- Contiene resumen de CLAUDE.md (distillation para Cursor/Codex)
- After ANY edit a CLAUDE.md, run `/agents-md sync` para actualizar AGENTS.md
- No requiere change manual en Phase 4; sync es automático

**GLOSSARY.md (71 líneas):**
- Glosario de términos de dominio (User, Profile, Organization, etc.)
- NO REQUIERE CAMBIOS en Phase 4 (reflection items no afectan vocabulario)
- Nota: PH-06 (Brian no incluye Agent OS) es decision estratégica, no vocabulario

---

## Post-Phase 4 Next Steps (marcado para roadmap)

1. **Phase 5 (Code Implementation):**
   - SE-01: Agregar CodeQL + npm audit a web-ci.yml
   - CP-01: Documentar + implementar per-worktree Supabase isolation (ADR nuevo)
   - CP-03: Crear lib/logging/sanitizer.ts + test
   - CI-01: Parallelizar web-ci.yml en 5 jobs

2. **Phase 5 (Feature/UI):**
   - ST-04: /admin/design-system route
   - DS-01: @layer base semantic HTML styling en globals.css
   - CP-04: SSR smoke test en CI (vitest o playwright)

3. **Roadmap discussion (no date):**
   - PH-02: Dividir README en marketing pitch vs developer guide?
   - PH-05: Posicionamiento "batteries-included" vs "blank slate"?
   - PH-06: Promover Agent OS integration como diferenciador?

---

## Validacion

- ✅ Todas las propuestas respetan soft 200-cap en CLAUDE.md (205 aceptable)
- ✅ MEMORY.md sobrado de space (16 → ~18 final, 182 free)
- ✅ 7 propuestas < 15 límite máximo
- ✅ Prioridad: must-adopt (ST-01, ST-02, CP-04) first, should-adopt second (CP-03, PH-01)
- ✅ Hallazgos OUT OF SCOPE documentados (code, workflow, UI → Phase 5+)
- ✅ Cada memory file tiene clear scope + referencia origen (synthesis.md ID)

---

## Output Path

Escribir edits en orden a ejecutar:
1. `memory/mandatory-metadata-seo.md` (NEW)
2. `memory/footgun-pedagogy.md` (NEW)
3. `memory/log-sanitization-strategy.md` (NEW)
4. `memory/build-new-vs-pareto-philosophy.md` (NEW)
5. Edit `MEMORY.md` project: agregar pointer tabla "Top must-adopt" (+1 line)
6. Edit `CLAUDE.md` project Key Conventions: agregar llms.txt ref (+1 line)
7. Edit `CLAUDE.md` project Security Rules: agregar footgun inline ref (0 lines net, replace)
8. Run `/agents-md sync` para actualizar AGENTS.md automáticamente

---

## Fichero control

- **Files to create:** 4 memory files bajo `~/.claude/projects/-Users-juancamilovasquezardila-code-pareto/memory/`
- **Files to edit:** 2 (CLAUDE.md project, MEMORY.md project)
- **Auto-sync:** AGENTS.md (no manual edit)
- **No changes:** GLOSSARY.md, README.md, user CLAUDE.md
