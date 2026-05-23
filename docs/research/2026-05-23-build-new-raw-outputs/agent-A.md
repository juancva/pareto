# Agent A: Philosophy, CLAUDE.md style, docs methodology

## Hallazgos (16 total)

### HALLAZGO #1: Tono Operacional vs Tono Arquitectonico
- bucket: philosophy
- severity: should-adopt
- effort: S
- value: M
- citation: build-new/CLAUDE.md:71-102 (seccion "common LLM footgun")
- pareto_state: CLAUDE.md menciona "critical standards" pero sin la pedagogia de footgun
- description: Brian dedica una seccion completa a "common LLM footgun" con ejemplo explicito de que sale mal (head :ok causa blank page). Pareto lista standards pero asume conocimiento previo. Tono Brian: "esto te atrapara, aqui esta la defensa". Tono Pareto: "esto es la regla". Patron pedagogico: documentar el problema primero, luego la solucion.

### HALLAZGO #2: Generator Markers para Secciones Regenerables
- bucket: standard
- severity: should-adopt
- effort: M
- value: H
- citation: build-new/CLAUDE.md:186-208 (`<!-- bm-design-system:start -->`)
- pareto_state: absent (no existe patron equivalente)
- description: Brian usa markers HTML para delimitar secciones generadas automaticamente. Permite regeneracion non-destructiva: una skill puede reescribir la seccion sin tocar comentarios custom fuera de los markers. Aplicable a: design-system, ADR metadata, capability inventory.

### HALLAZGO #3: Date-Based Versioning (YYYY.MM.DD) vs Semver
- bucket: standard
- severity: nice-to-have
- effort: XS
- value: M
- citation: build-new/CHANGELOG.md (formato 2026.5.9, 2026.5.8, 2026.4.27)
- pareto_state: Semver + unreleased
- description: Brian usa date-based versioning (calendar versioning). Pareto usa semver. No es blocking adoptar (es cosmetico), pero es pattern que refleja "este es un template vivo, no una biblioteca".

### HALLAZGO #4: llms.txt Convention (llmstxt.org)
- bucket: standard
- severity: nice-to-have (FLAG: probablemente should-adopt o must-adopt si SEO+AI discovery importa)
- effort: XS
- value: H
- citation: build-new/public/llms.txt
- pareto_state: absent
- description: Brian expone /public/llms.txt siguiendo la convencion de llmstxt.org. LLM crawlers (Claude, GPT, Perplexity) lo consumen directamente sin renderizar JS. Pareto NO lo tiene. Implementable en <30 min.

### HALLAZGO #5: Metadata Requirements Manifesto (every page, no exceptions)
- bucket: philosophy
- severity: must-adopt
- effort: S
- value: H
- citation: build-new/CLAUDE.md:140-177 (seccion "Page metadata (every page, no exceptions)")
- pareto_state: CLAUDE.md menciona "SEO defaults" pero no con la tonalidad NO EXCEPTIONS
- description: Brian es explicito: TODOS los pages deben tener 4 atributos (<title>, description, og:title, og:description). Enumera rules (length limits, uniqueness, social tuning). Aplicable: crear "mandatory metadata" rule en Pareto con checklist.

### HALLAZGO #6: Estructura Monolitica vs Distribuida
- bucket: docs
- severity: reflection
- effort: M
- value: M
- citation: build-new/CLAUDE.md (214 lineas, monolitico) vs Pareto/CLAUDE.md (203) + AGENTS.md + MEMORY.md + .claude/rules/ + agent-os/standards/
- description: Brian mantiene CASI TODO en un CLAUDE.md. Pareto distribuye. Trade-off: monolitico = facil copiar para forks; distribuido = mas modular pero requiere jumping.

### HALLAZGO #7: Inertia Footgun Deep-Dive (3 pantallas de pedagogia)
- bucket: standard
- severity: should-adopt
- effort: M
- value: M
- citation: build-new/CLAUDE.md:71-103
- pareto_state: Existe "backend-layer-selection" rule pero NO la pedagogia del footgun
- description: Brian dedica una seccion completa a "por que head :ok causa blank page" + patron CORRECTO + test assertion. Enseña el "por que" antes de la regla. Patron aplicable a Pareto: documentar footguns con "por que esto sale mal".

### HALLAZGO #8: Separacion clara de publicos: README (venta) vs CLAUDE.md (builders)
- bucket: philosophy
- severity: reflection
- effort: S
- value: M
- citation: build-new/README.md (27 lineas) vs build-new/CLAUDE.md (214 lineas)
- pareto_state: Pareto/README.md (295 lineas combina venta + tech stack)
- description: Brian separa: README es para "quiero forkear", CLAUDE.md es para "trabajo en este repo". Pareto combina. Reflexion: podria dividir Pareto README en "one-liner + features" y "forking guide"?

### HALLAZGO #9: Robots.txt + Sitemap + llms.txt en Triada
- bucket: standard
- severity: should-adopt
- effort: S
- value: H
- citation: build-new/public/robots.txt + sitemap + llms.txt + CLAUDE.md:130-139 docs la triada
- pareto_state: Pareto tiene sitemap, robots.ts. NO tiene llms.txt. NO documenta triada
- description: Brian documenta como estan linked. Pareto deberia: crear /public/llms.txt + documentar la triada.

### HALLAZGO #10: Design System as Regenerable Section
- bucket: standard
- severity: should-adopt
- effort: L
- value: H
- citation: build-new/CLAUDE.md:186-208 (bm-design-system markers + regeneration rule)
- pareto_state: Pareto tiene seccion design-system en CLAUDE.md (no regenerable)
- description: Brian envuelve seccion design-system en bm-design-system markers. Permite que una skill regenere tokens + primitives sin tocar custom.

### HALLAZGO #11: Deployment Guide como Documento Operacional
- bucket: docs
- severity: should-adopt
- effort: M
- value: H
- citation: build-new/docs/hatchbox-deployment-guide.md
- pareto_state: Pareto tiene operations-sop/ pero menos detallado por hosting
- description: Brian documenta EXACTAMENTE que rellenar en Hatchbox UI. Pareto tiene deployment pero mas generico. Patron: para cada hosting target (Vercel, Fly), dedicar doc step-by-step.

### HALLAZGO #12: Explicit Off-site docs Strategy
- bucket: philosophy
- severity: reflection
- effort: S
- value: M
- citation: build-new/README.md:5 link a buildermethods.com
- pareto_state: Pareto mantiene TODA la documentacion on-repo (DAC)
- description: Brian linkea afuera para docs extensos. Pareto lo mantiene todo adentro. Trade-off.

### HALLAZGO #13: ADR Density: 95 vs 187
- bucket: standard
- severity: reflection
- effort: L
- value: M
- citation: build-new: 1 doc; Pareto: 95 ADRs + 187 standards
- description: Brian minimalista; Pareto exhaustivo. No es "mejor/peor", es filosofia diferente.

### HALLAZGO #14: Tono de "Permissividad Controlada" en Convenciones
- bucket: philosophy
- severity: nice-to-have
- effort: S
- value: M
- citation: build-new/CLAUDE.md:186-208 ("If a needed UI element is missing, propose it as a design-system addition")
- pareto_state: Pareto tiene "Design System" pero tone es "must use shadcn, never custom"
- description: Brian invita extension, Pareto prescribe. Ambas validas.

### HALLAZGO #15: Verification Workflow Documentado
- bucket: standard
- severity: nice-to-have
- effort: S
- value: M
- citation: build-new/CLAUDE.md:212-214 (verify con agent-browser skill)
- pareto_state: Pareto tiene testing pero no explicit "manual verification checklist"
- description: Brian documento el "after" workflow: implementar + run tests + verify en agent-browser + screenshot. Patron: documentar el "verification phase".

### HALLAZGO #16: CLAUDE.md como Contrato vs CLAUDE.md como Referencia
- bucket: philosophy
- severity: reflection
- effort: S
- value: H
- citation: build-new/CLAUDE.md tono imperativo: "NEVER use head :ok"
- pareto_state: Pareto usa severity hierarchy (CRITICAL > MANDATORY > Standard)
- description: Brian escribe como contrato vivo; Pareto como inventory de standards. Brian gana en clarity of consequences.
