# Agent F: Audit de Skills/Agents/Rules/Commands Pareto

## Resumen ejecutivo

**Propuestas: 13 acciones** (7 NEW, 4 EDIT, 1 PROMOTE, 1 KEEP)
- **NEW**: 3 skills (llms-txt-sync, security-scanning-setup, ssr-test-generator) + 2 rules (mandatory-page-metadata, log-sanitization) + 2 standards (semantic-html-styling, worktree-db-isolation)
- **EDIT**: /template-readiness (agregar llms.txt + security scanning checks), /ship-feature (agregar SSR test gate), /polish-template (expandir design system cluster), /suggest-smoke-test (complementar SSR coverage)
- **PROMOTE**: suggest-smoke-test (de suggest-smoke-test.md Pareto local → user-level para uso cross-template)
- **KEEP**: logging-enforcement.md (ya cubre sanitización en patrón, solo necesita linked skill)

Effort total: XS + S + S + S + M + M = **~2 sprints** de implementación incremental.

---

## Propuestas detalladas

| Accion | Tipo | Nombre/Path | Hallazgo origen | Severity | Effort | Value | Status | Comando/Nota |
|---|---|---|---|---|---|---|---|---|
| **NEW** | skill | llms-txt-sync | ST-01 (llms.txt convention) | must-adopt | XS | H | proyecto | `/create-artifact` → Trigger: "when route is /public, ensure listed in llms.txt". Workflow: auto-generate /public/llms.txt from routes + robots.txt + sitemap. Integrable en /ship-feature gate. |
| **NEW** | skill | security-scanning-setup | SE-01 (CI security scanning) | must-adopt | M | H | proyecto | `/create-artifact` → orchestrates adding CodeQL + npm audit to web-ci.yml. Includes: workflow file template, integration guide, reporting. Blockers: requires project .github/workflows/ write. |
| **NEW** | skill | ssr-test-generator | CP-04 (SSR smoke test) | must-adopt | M | H | proyecto | `/create-artifact` → generates /test/e2e/ssr-validation.test.ts. Renders pages SSR, validates <title> + og:* in HTML. Integrable en /generate-qa-tests post-feature flow. |
| **NEW** | rule (project) | mandatory-page-metadata.md | ST-02 (mandatory metadata) | must-adopt | S | H | proyecto | Auto-detect: when .tsx file created in app/*/page.tsx without metadata export. CI gate: verify all routes export {title, description, openGraph}. Link to /generate-seo-metadata skill (future). |
| **NEW** | rule (project) | log-sanitization.md | CP-03+SE-02 (parameter logging) | should-adopt | S | H | proyecto | Pattern: require lib/logging/sanitizer.ts for server-side code. Redact: passw, email, token, secret, _key, cvv, ssn, otp. Link to existing logging-enforcement rule. Enforcement: linting or middleware check. |
| **NEW** | standard (project) | semantic-html-styling.md | DS-01+ST-07 (semantic HTML base) | must-adopt | M | H | proyecto | Design system: document how h1-h6, a, p, label auto-receive font-size/color/family via @layer base (without utilities). Complements: ST-08 (@layer components for .btn/.badge). Adds to: agent-os/standards/frontend/. |
| **NEW** | standard (project) | worktree-db-isolation.md | CP-01 (per-worktree DB) | must-adopt | M | H | proyecto | Supabase: document how to auto-suffix project ID per worktree path (env var override or Supabase CLI integration). Applies to: .claude/rules/supabase-project.md + CLAUDE.md devops section. |
| **EDIT** | skill existente | /template-readiness | ST-01, SE-01, ST-02 | — | S | H | user | **Dimension 5 expansion**: add llms.txt check (public files listed), security headers + CI scanning check (CodeQL/npm audit jobs present). Severity: now FAIL if missing. Affects: audit report table. |
| **EDIT** | skill existente | /ship-feature | CP-04 (SSR test gate) | — | S | H | user | **Pre-release gate**: add SSR smoke test validation step. When shipping: invoke ssr-test-generator or run existing E2E tests. Gating: fail if <title> or og:* missing in any route's HTML. |
| **EDIT** | skill existente | /polish-template | DS-01, DS-02, ST-04, ST-08 | — | M | H | proyecto | **Design System Cluster phase**: new subsection for semantic HTML + responsive typography + @layer components + live design system route. Orchestrates: globals.css edits, /admin/design-system route scaffolding, design tokens review. |
| **EDIT** | skill existente | /suggest-smoke-test | CP-04 | — | XS | M | user | Extend triggers: suggest `/smoke-test` ALSO after SSR validation passes (currently only post-implementation). Ensures post-deploy validation runs on production/staging. |
| **PROMOTE** | rule → command | suggest-smoke-test → /smoke-test-suggest | — | — | XS | M | user | Move /Users/juancamilovasquezardila/code/pareto/.claude/rules/suggest-smoke-test.md logic to user-level skill so cross-template projects (not just Pareto) benefit from proactive smoke test suggestion gate. Rename to avoid collision. |
| **KEEP** | rule (project) | logging-enforcement.md | CP-03/SE-02 (parameter logging) | — | — | — | proyect | Existing rule already covers pattern. Link new rule log-sanitization.md + future sanitizer-lib skill to this for complete enforcement stack. |

---

## Mappeo de hallazgos a acciones

### Cluster 1: SEO/Discovery (ST-01 + ST-02 + CP-04)
- **ST-01 (llms.txt):** NEW skill llms-txt-sync (XS effort, auto-generate)
- **ST-02 (mandatory metadata):** NEW rule mandatory-page-metadata.md (S effort, CI gate)
- **CP-04 (SSR smoke test):** NEW skill ssr-test-generator (M effort) + EDIT /ship-feature (S effort, gate pre-release)

**Recomendacion:** Ejecutar en orden: metadata rule → ssr-test skill → llms-txt sync. Formar un issue cluster "SEO validation triple".

### Cluster 2: Security CI (SE-01 + CI-01 + CI-02 + CI-03)
- **SE-01 (security scanning):** NEW skill security-scanning-setup (M effort, CodeQL + npm audit)
- **CI-01 (parallel jobs):** EDIT web-ci.yml manualmente (no skill necesaria, está fuera de scope Phase 4)
- **CI-02 (E2E headless):** Covered by ssr-test-generator
- **CI-03 (vitest parallel):** EDIT turbo.json --pool=threads (config-only, no skill)

**Recomendacion:** security-scanning-setup es el blocker critico. CI-01 + CI-03 son mejoras nice-to-have post-security.

### Cluster 3: Design System DX (DS-01 + DS-02 + ST-04 + ST-08)
- **DS-01 + ST-07 (semantic HTML):** NEW standard semantic-html-styling.md
- **DS-02 (responsive typography):** Covered en mismo standard (CSS clamp documentation)
- **ST-04 (live design system route):** EDIT /polish-template (new subsection Design System Cluster)
- **ST-08 (@layer components):** Documentado en semantic-html-styling standard

**Recomendacion:** Todo bajo un issue "Design System Polish": globals.css edits + route scaffolding + doc standard.

### Cluster 4: Logging Sanitization (CP-03 + SE-02)
- **CP-03 + SE-02 (parameter logging):** NEW rule log-sanitization.md (linked a logging-enforcement existente) + future skill lib/logging/sanitizer.ts scaffold

**Recomendacion:** Rule ahora, skill después (post design de sanitization fields).

### Cluster 5: Worktree + Metadata Isolation (CP-01)
- **CP-01 (per-worktree DB):** NEW standard worktree-db-isolation.md (envuelto en supabase/rules)

**Recomendacion:** Documentar en CLAUDE.md devops section + update .claude/rules/supabase-project.md con env var override pattern.

### Reflection items (NO ACCIONES)
- **PH-01 (footgun pedagogy):** KEEP. Pareto puede adoptar este tono sin artefacto nuevo (actualizar CLAUDE.md existente es editor-driven, no tooling).
- **ST-03 (bm-* markers):** KEEP. Pattern identificado pero no hay hallazgo operacional fuerte. Documentar como nice-to-have en agent-os/standards/.
- **ST-05 (verification workflow):** KEEP. Ya cubierto implícitamente por /verify skill + suggest-smoke-test gate.
- **CI-04 (Conductor.json):** reflection-only. Pareto worktrees es más portable.

---

## Estimación de esfuerzo total

| Tipo | Count | Effort | Suma |
|---|---|---|---|
| NEW skills | 3 | XS + M + M | 6 pts |
| NEW rules | 2 | S + S | 4 pts |
| NEW standards | 2 | M + M | 8 pts |
| EDIT skills | 4 | S + S + M + XS | 7 pts |
| PROMOTE | 1 | XS | 1 pt |
| **TOTAL** | **12** | — | **~26 pts** (~2 sprints de 13 pts/sprint) |

---

## Prioridad recomendada

**Phase 4.1 (Week 1) - Must-adopt**
1. NEW rule: mandatory-page-metadata.md (bloquea semantic HTML progress)
2. NEW skill: security-scanning-setup (reputación crítica)
3. NEW standard: semantic-html-styling.md (base para design system)

**Phase 4.2 (Week 2) - Should-adopt**
4. NEW skill: ssr-test-generator + EDIT /ship-feature (SSR validation gate)
5. NEW skill: llms-txt-sync (trivial, alta visibilidad)
6. NEW standard: worktree-db-isolation.md (dev DX)

**Phase 4.3 (Week 3+) - Nice-to-have**
7. NEW rule: log-sanitization.md (complementa enforcement)
8. EDIT /polish-template (design system cluster)
9. EDIT /template-readiness (score expansion)

---

## Cross-references y actualizaciones necesarias

- **Pareto CLAUDE.md:**
  - Agregar seccion "## Mandatory Page Metadata" (link a rule + standard)
  - Agregar seccion "## Worktree DB Isolation" (devops section, link a standard)
  - Agregar seccion "## Semantic HTML Styling" (design system, link a standard)

- **Pareto ADRs:**
  - ADR-0022 (logging): extend con log sanitization decision
  - ADR-NEW (si se adopta): "Per-Worktree Database Isolation" → devops implications

- **Agent OS standards:**
  - Crear: agent-os/standards/frontend/semantic-html-styling.md
  - Create: agent-os/standards/supabase/worktree-db-isolation.md

---

## Notas finales

1. **No hay DELETE:** ningún artefacto Pareto es redundante (logging-enforcement → log-sanitization es additive).

2. **No hay DEMOTE:** suggest-smoke-test.md Pareto es bueno, pero promover a user-level NO remueve version proyecto (ambas coexisten, proyecto-level override si es necesario).

3. **Skills que deberian referenciar nuevos artefactos:**
   - /template-readiness → "run /security-scanning-setup if checks fail"
   - /polish-template → "design-system phase invokes ssr-test-generator + semantic-html update"
   - /ship-feature → "includes ssr-test gate"

4. **Testing las propuestas:**
   - NEW rules: `find apps/web/app -name "page.tsx" | xargs grep -L "export const metadata"` (manual validation primero)
   - NEW skills: run con forked template, verificar output
   - EDIT skills: run /template-readiness + /ship-feature con estos cambios, confirm gates work

5. **Oportunidad adicional (future):**
   - Cuando llms-txt-sync + security-scanning-setup + ssr-test-generator se estabilicen, considerar crear un AGENT "template-seo-security-setup" que orqueste los tres.
   - Similar a cómo /polish-template orquesta multiple sub-skills, un agente "fork-audit-and-fix" podría automatizar todo el flujo SI/THEN.

---

Generated by Agent F (Phase 4 Audit) on 2026-05-23.
