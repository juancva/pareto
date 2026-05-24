# Synthesis Phase 3: Hallazgos consolidados build-new vs Pareto

## Resumen ejecutivo

- Total hallazgos crudos input: 79 (A:16, B:20, C:20, D:23)
- Despues de dedup: 48 hallazgos unicos
- Distribucion por severity: must-adopt=6, should-adopt=15, nice-to-have=14, skip-stack=7, skip-ya-tenemos=5, reflection=6

---

## Top 10 hallazgos priorizados (must-adopt + should-adopt mas altos por valor)

| # | Hallazgo | Bucket | Severity | Effort | Value | Brecha vs Pareto en 1 linea |
|---|---|---|---|---|---|---|
| 1 | Security scanning en CI (CodeQL / npm audit / Snyk) | security | must-adopt | M | H | Pareto CI tiene zero security scanning; inaceptable para template forkable |
| 2 | llms.txt en triada con robots.txt + sitemap | standard | must-adopt | XS | H | Pareto no tiene llms.txt; implementable en <30 min, captura AI crawlers |
| 3 | Per-worktree DB isolation via Supabase project-per-worktree | code-pattern | must-adopt | M | H | Pareto multi-worktree comparte slot 0, causa schema contention en paralelo |
| 4 | Mandatory page metadata enforcement (lint-gate en CI) | standard | must-adopt | S | H | Pareto tiene base layout metadata pero per-route es opt-in, gaps SEO silenciosos |
| 5 | SSR smoke test: render paginado + validar head tags en HTML raw | ci-cd | must-adopt | M | H | Pareto no valida que metadata exports realmente rendericen en HTML (SSR drift) |
| 6 | Footgun pedagogy en CLAUDE.md (problema antes de la regla) | philosophy | should-adopt | S | H | Pareto lista standards sin explicar "por que esto te atrapara" |
| 7 | Parameter logging sanitizer (redactar passw/token/email en logs) | security | should-adopt | S | H | Pareto logError() sin redaccion; risk de PII en server logs |
| 8 | Design system live route /admin/design-system en vivo | standard | should-adopt | S | H | Pareto delega a Storybook externo; live route acelera iteracion UI |
| 9 | CI paralelo: 5 jobs (security, lint, typecheck, test, system) | ci-cd | should-adopt | M | H | Pareto CI monolitico; un fallo oculta todos los demas |
| 10 | Generator markers (bm-design-system:start/end) para regen non-destructiva | standard | should-adopt | M | H | Pareto no tiene markers; regenerar seccion destruye custom fuera de ella |

---

## Matriz completa consolidada (todos los hallazgos)

### Bucket: philosophy

| ID | Hallazgo | Severity | Effort | Value | Sources | Pareto state | Description |
|---|---|---|---|---|---|---|---|
| PH-01 | Footgun pedagogy: documentar el problema antes de la regla | should-adopt | S | H | A(#1,#7) | absent: CLAUDE.md lista standards sin "por que esto te atrapa" | Brian dedica seccion "common LLM footgun" con ejemplo concreto (head :ok = blank page). Pareto prescribe sin ensenar las consecuencias. Patron: problema primero, solucion despues. |
| PH-02 | Separacion de publicos: README vende, CLAUDE.md construye | reflection | S | M | A(#8) | Pareto README mezcla venta + tech stack (295 lineas) | Brian: README 27 lineas (fork-me), CLAUDE.md 214 (instrucciones). Pareto podria dividir. Punto de discusion de roadmap, no accion urgente. |
| PH-03 | Estructura monolitica vs distribuida de documentacion de AI | reflection | M | M | A(#6) | Pareto distribuye en CLAUDE.md + rules + standards + MEMORY | Brian todo en CLAUDE.md (facil fork). Pareto modular (facil mantener). Trade-off sin ganador. |
| PH-04 | Off-site docs strategy vs DAC inline | reflection | S | M | A(#12) | Pareto mantiene todo on-repo (DAC) | Brian linkea afuera para docs extensos. Pareto todo adentro. Trade-off de discoverability. |
| PH-05 | "Blank slate with strong opinions" vs "batteries-included" | reflection | M | H | A(implícito), Plan(#21) | Pareto es batteries-included | Filosofia diferente. No es accion sino decision de roadmap y posicionamiento del template. |
| PH-06 | Brian no incluye Agent OS en build-new | reflection | S | M | A(#13), Plan(#22) | Pareto tiene 51 agents, 195 standards | Cuestion estrategica: que dice esto sobre adoption de AOS en templates de terceros? |

---

### Bucket: docs

| ID | Hallazgo | Severity | Effort | Value | Sources | Pareto state | Description |
|---|---|---|---|---|---|---|---|
| DO-01 | Deployment guide prescriptivo por hosting target (step-by-step UI fields) | should-adopt | S | M | A(#11), D(#20) | Pareto: docs/operations-sop/deployment.md generico (55 lineas) | Brian: hatchbox-deployment-guide.md 100+ lineas con exactamente que rellenar en cada campo UI. Pareto mas portable pero menos hand-holding. Patron: crear docs/operations-sop/vercel-deployment.md detallado. |
| DO-02 | Date-based versioning CHANGELOG (YYYY.MM.DD) vs semver | nice-to-have | XS | M | A(#3) | Pareto usa semver + [Unreleased] | Calendar versioning refleja "template vivo". Cosmetico; no blocking. |
| DO-03 | ADR density: minimalista (Brian 1 doc) vs exhaustivo (Pareto 95) | reflection | N/A | M | A(#13) | Pareto: 95 ADRs + 187 standards | Filosofia diferente. Ninguno mejor. Discusion de que tan pesado debe ser el template para forkers. |

---

### Bucket: standard

| ID | Hallazgo | Severity | Effort | Value | Sources | Pareto state | Description |
|---|---|---|---|---|---|---|---|
| ST-01 | llms.txt convention (llmstxt.org) en triada con robots + sitemap | must-adopt | XS | H | A(#4,#9), D(#9) | absent: Pareto tiene sitemap+robots pero no llms.txt | Expone /public/llms.txt; AI crawlers (Claude, GPT, Perplexity) lo consumen sin renderizar JS. Implementable en <30 min. Aparece en 3 agentes = valor confirmado +1. |
| ST-02 | Mandatory page metadata enforcement (title, description, og:*, no exceptions) | must-adopt | S | H | A(#5), B(#4) | partial: base layout metadata existe, per-route opt-in | Brian: TODOS los pages tienen 4 atributos con length limits, uniqueness rules. Pareto: route overrides son opt-in. Gap SEO silencioso en templates forkeados. Adoptar: lint o CI gate que falle si ruta sin metadata export. |
| ST-03 | Generator markers bm-*:start/end para secciones regenerables | should-adopt | M | H | A(#2,#10), C(#17) | absent | Markers HTML permiten que una skill regenere seccion sin tocar custom fuera de markers. Aplicable a: design-system block en CLAUDE.md, ADR metadata, capability inventory. |
| ST-04 | Design system live route /admin/design-system | should-adopt | S | H | A(implícito), C(#2,#16) | absent: Pareto delega a Storybook externo | Route en vivo renderiza tokens/componentes con feedback instantaneo. Gana en velocidad iterativa. Pareto puede tener AMBAS (live route + Storybook). Aparece en 2 agentes. |
| ST-05 | Verificacion workflow documentado (implement + test + verify + screenshot) | nice-to-have | S | M | A(#15) | absent: Pareto tiene testing pero no checklist post-impl | Brian documenta el "after" workflow explicito. Patron adoptable como seccion en CLAUDE.md. |
| ST-06 | Permissividad controlada en convenciones de design system | nice-to-have | S | M | A(#14) | Pareto: "must use shadcn, never custom" | Brian invita extension ("If missing, propose as design-system addition"). No es accion directa sino tono. |
| ST-07 | Semantic HTML base styling (h1-h6 auto-estilizados sin utilities) | should-adopt | M | H | C(#3,#12) | absent: Pareto solo @layer base (resets), relies on CVA | h1-h6 reciben font-size/color/family automaticamente sin className. DRY en content-heavy pages. Reduce className noise. |
| ST-08 | CSS @layer components para .btn, .form-control, .badge (reducir CVA verbosity) | should-adopt | S | M | C(#11) | absent: Pareto relies entirely on CVA | Build-new: @layer components explicita. Permite <button className="btn btn-primary"> sin CVA. Pareto podria agregar @layer components como complemento. |

---

### Bucket: code-pattern

| ID | Hallazgo | Severity | Effort | Value | Sources | Pareto state | Description |
|---|---|---|---|---|---|---|---|
| CP-01 | Per-worktree DB isolation (auto-suffix Supabase project per worktree path) | must-adopt | M | H | B(#1) | absent: Pareto usa slot 0 compartido para todos los worktrees | Build-new auto-sufija DB por path de worktree. Pareto multi-worktree intensivo; schema contention es problema real. Transferible via env var override en Supabase client selection o Supabase CLI project-per-worktree. |
| CP-02 | Declarative auth skip (allow_unauthenticated macro vs lista de rutas) | nice-to-have | S | M | B(#3) | partial: PUBLIC_ROUTES set en proxy.ts, menos declarativo | Macro es DRY y self-documenting. Pareto: hardcoded PUBLIC_ROUTES. Transferible como @public route annotation en layout groups o Set tipado con JSDoc. |
| CP-03 | Parameter logging sanitizer (redactar passw/token/email/ssn/cvv en logs) | should-adopt | S | H | B(#14), D(#11) | absent: lib/logging.ts sin redaccion de PII | Build-new filtra: passw, email, secret, token, _key, crypt, salt, otp, cvv. Pareto logError() puede loguear inputs de usuario. Adoptar: lib/logging/sanitizer.ts o middleware pino/winston. Aparece en 2 agentes. |
| CP-04 | SSR smoke test (render + POST + validar head tags en HTML raw) | must-adopt | M | H | B(#6) | absent | Build-new: spawna SSR server, POST render request, assert <title> + og:* en HTML. Pareto: no valida que metadata exports realmente lleguen al HTML. Implementar con @testing-library/node o Playwright SSR mode. |
| CP-05 | Rate limiting declarativo en auth endpoints (10 req / 3 min) | should-adopt | S | M | B(#19) | partial: DDoS via Vercel middleware, brute-force auth sin limites | Build-new: rate_limit gem declarativo. Pareto: agregar @upstash/ratelimit a /auth/login y /auth/signup. |
| CP-06 | CurrentAttributes global context (vs prop drilling) | skip:stack-incompatible | N/A | M | B(#2) | Pareto: useProfile() + React Context | Rails-only patron. Pareto equivalent es useProfile() hook + requireAuth() guard. Ambos stack-appropriate. |
| CP-07 | Session model + bcrypt auth (Rails has_secure_password) | skip:stack-incompatible | N/A | L | B(#8) | Supabase Auth managed | Rails/bcrypt fundamental. No portable. Pareto tiene Supabase Auth (mejor UX, MFA, compliance). |
| CP-08 | Inertia response rules (redirect vs render, head :ok footgun) | skip:stack-incompatible | N/A | M | B(#5) | Next.js enforce implicitamente | Inertia-specific. Next.js no tiene este footgun (redirect() es explicito). No action. |
| CP-09 | Inertia SSR toggle (production auto-on, local opt-in via ENV) | skip:stack-incompatible | N/A | M | B(#18) | Next.js SSR always-on | Inertia-specific pattern. No transferible. |
| CP-10 | Type-safe end-to-end props con PageProps<T> generic | should-adopt | S | H | B(#7) | partial: hooks tipados, RPC shapes no unificados | Build-new: PageProps<T> unifica CurrentUser+flash+errors con page-specific T. Pareto podria: ParetoCoreProps + usePageProps<T> en packages/hooks. |
| CP-11 | AppShell/AuthShell layout pattern (compound components) | nice-to-have | XS | M | B(#9), C(#5) | Pareto: route groups + layout.tsx | Pareto approach mas declarativo (per-route tree). Ambos validos. No action necesario. |
| CP-12 | Password validation max(72) + whitespace refine (bcrypt cap) | nice-to-have | XS | M | B(#17) | Pareto: packages/validators ya documenta max(72) | Pareto mas adelante aqui. Build-new debe actualizar. |

---

### Bucket: ui-ux

| ID | Hallazgo | Severity | Effort | Value | Sources | Pareto state | Description |
|---|---|---|---|---|---|---|---|
| UI-01 | Tailwind v4 + @theme directive CSS-first vs programmatic | should-adopt | M | H | C(#1) | Pareto YA en v4 (apps/web/app/globals.css @theme inline) | Ambos son v4. Build-new mas directo (CSS-first), Pareto mas programmatic (tokens.ts). Comparar approaches; probablemente no requiere cambio. |
| UI-02 | Theme switching custom (applyTheme + useTheme + media listener) | should-adopt | S | M | C(#6) | probable next-themes (verificar) | Build-new: solido con lazy init, system pref fallback. Pareto: documentar si usa next-themes y que hace por defecto. |
| UI-03 | Button CVA minimal (6 variants, estilos en @layer) vs verbose (~15 variants) | nice-to-have | XS | M | C(#4) | Pareto: CVA ~15 variants con aria-states | Build-new mas mantenible si estilos cambian. Pareto mas expressive. No hay ganador claro; es decision de paleta. |
| UI-04 | Data table pattern completo (filtering, sorting, pagination) | skip:ya-tenemos | N/A | M | C(#14) | Pareto: components/data-table/ directorio completo | Pareto adelante. Build-new simple. No action. |
| UI-05 | Form libraries: Inertia useForm vs react-hook-form + Zod | skip:stack-incompatible | N/A | H | C(#15) | Pareto: react-hook-form + Zod (correcto para stack) | Incompatible por stack. Ambas correctas. No action. |
| UI-06 | Modal/Dialog + Sheet pattern decision tree | skip:ya-tenemos | N/A | H | C(#10) | Pareto: agent-os/standards/frontend/modal-sheet-drawer-patterns.md maduro | Pareto adelante. Build-new debe aprender de Pareto aqui. |

---

### Bucket: design-system

| ID | Hallazgo | Severity | Effort | Value | Sources | Pareto state | Description |
|---|---|---|---|---|---|---|---|
| DS-01 | Semantic HTML base styling: h1-h6, a, p, label auto-estilizados via @layer base | must-adopt | M | H | C(#3,#12) | partial: globals.css solo resets basicos, no semantic styles | Build-new: h1 recibe font-size/color/family automaticamente. Pareto: requiere utility classes (text-2xl) en cada tag. Build-new es DRY, reduce noise en content-heavy pages. Transferible via @layer base extension en globals.css. |
| DS-02 | Typography responsive sin utilities (h1 1.75rem -> 2.25rem at 400px) | should-adopt | S | M | C(#12) | Pareto: utility-driven (text-2xl lg:text-4xl) | Build-new: font scaling via CSS clamp sin utilities. Mas mantenible para editorial. Complementa DS-01. |
| DS-03 | Color system puro oklch (eliminar hex residual de build-new) | nice-to-have | XS | M | C(#13) | Pareto: 100% oklch (adelante) | Pareto adelante. Build-new mezcla oklch + hex. Observacion en sentido inverso. |
| DS-04 | Folder structure frontend (app/javascript vs app/frontend split) | skip:stack-incompatible | N/A | M | C(#7) | Pareto: apps/web/ monolito Next.js | Stack-bound (Inertia + Rails + Vite). No comparable. |
| DS-05 | Path alias @/* consistency documentada | nice-to-have | XS | L | C(#8) | Pareto: probable @/* a apps/web/ | Ambos tienen alias. Solo documentar en README. Muy bajo ROI. |
| DS-06 | Component naming PascalCase singular | skip:ya-tenemos | N/A | M | C(#9) | Pareto: sigue shadcn pattern (alineados) | Ambos alineados. No action. |

---

### Bucket: security

| ID | Hallazgo | Severity | Effort | Value | Sources | Pareto state | Description |
|---|---|---|---|---|---|---|---|
| SE-01 | Security scanning en CI (CodeQL / npm audit / Snyk / semgrep) | must-adopt | M | H | D(#1,#23) | absent: web-ci.yml tiene lint+typecheck+test+build, ZERO security scan | GAP CRITICO. Brakeman en Rails escanea SQLi, XSS, Mass Assignment, CSRF. Pareto debe agregar: npm audit en cada CI run + CodeQL workflow (GitHub native, gratis para public) o Snyk. Template forkable sin security scanning es riesgo reputacional. |
| SE-02 | Parameter logging sanitizer (passw/token/email/ssn/cvv redactado) | should-adopt | S | H | B(#14), D(#11) | absent: lib/logging.ts sin filtros de PII | Mismo hallazgo que CP-03. Listado en security por impacto: user inputs en server logs = PII leak. |
| SE-03 | .worktreeinclude para .env + credentials en worktrees | skip:ya-tenemos | N/A | M | D(#8) | Pareto: .worktreeinclude confirmado (con caveat: manual worktree requiere cp) | Ambos lo tienen. No action. |
| SE-04 | CSP initializer (documentado aunque deshabilitado por defecto) | nice-to-have | S | L | B(#13), D(#10) | partial: CSP gotcha documentada en memory, next.config.ts | Build-new: template comentado con notas dev. Pareto: Vercel maneja. Si custom CSP necesario: documentar patron en standards. Low ROI actual. |

---

### Bucket: ci-cd

| ID | Hallazgo | Severity | Effort | Value | Sources | Pareto state | Description |
|---|---|---|---|---|---|---|---|
| CI-01 | CI paralelo: 5 jobs separados (security, lint, typecheck, test, system) | should-adopt | M | H | D(#2) | Pareto: 1 job monolitico secuencial en web-ci.yml | Feedback mas rapido + fallos aislados. Un fallo en lint no bloquea ver si tests pasan. Transferible: separar web-ci.yml en jobs paralelos con needs: para dependencias. |
| CI-02 | System tests con Chrome headless + screenshot artifact on failure | should-adopt | M | H | D(#3) | absent: Pareto vitest solo unit | Build-new: captura tmp/screenshots on CI failure. Pareto deberia agregar E2E headless con Playwright y artifact upload on failure. |
| CI-03 | Vitest parallel workers (--parallel flag para CI speedup) | should-adopt | XS | H | D(#13) | absent en turbo.json | Simple: agregar vitest --pool=threads en CI. Speedup proporcional a CPU disponible. |
| CI-04 | Conductor.json (parallel workspaces orchestration) | reflection | L | L | D(#7) | Pareto: worktrees + .worktreeinclude (mas portable) | Conductor requiere CLI adicional. Pareto worktrees es git-native. Pareto adelante aqui. Punto de discusion: vale documentar Conductor como alternativa para equipos? |
| CI-05 | Procfile.dev + Procfile.ssr bifurcacion (foreman/overmind) | skip:stack-incompatible | N/A | M | D(#6) | Pareto: turbo run dev | Stack-bound. No comparable. |
| CI-06 | Mobile CI matrix (Expo, EAS, 4 jobs) | skip:stack-incompatible | N/A | H | D(#19) | Pareto ya tiene mobile-*.yml | En sentido inverso: build-new carece de mobile CI. No action para Pareto. |

---

### Bucket: onboarding-fork

| ID | Hallazgo | Severity | Effort | Value | Sources | Pareto state | Description |
|---|---|---|---|---|---|---|---|
| OF-01 | bin/setup script idempotente para nuevo desarrollador | nice-to-have | S | H | D(#4) | Pareto: scripts/dev-start.sh (MAS elaborado: Docker, Supabase, ports, inject keys) | Pareto adelante. Build-new asume tooling instalado; Pareto detecta e instala. Observacion en sentido inverso. |
| OF-02 | bin/dev con cascade detector (overmind > hivemind > foreman) | nice-to-have | S | M | D(#5) | Pareto: package.json turbo (opinionado) | Build-new permite developer choice. Pareto forza turbo. Tradeoff opinion vs flexibilidad. |
| OF-03 | Email preview local (letter_opener_web) | nice-to-have | S | M | D(#12) | Pareto: Resend, dev debe ir a dashboard | Patron transferible: @react-email/render + local preview server. Mejora DX para templates con email. |
| OF-04 | .env.example MISSING en build-new, PRESENTE en Pareto | skip:ya-tenemos | N/A | H | D(#16) | Pareto: apps/web/.env.example (30+ lineas) | Pareto adelante. Build-new debe agregar. No action para Pareto. |
| OF-05 | Fork guide + automation (create-project.sh) | skip:ya-tenemos | N/A | H | D(#21) | Pareto: docs/fork-guide.md + scripts/create-project.sh | Pareto adelante. Build-new fork manual (4 steps). |
| OF-06 | Operations SOP documentacion (7 docs vs 1) | skip:ya-tenemos | N/A | M | D(#22) | Pareto: 7 docs en operations-sop/ | Pareto adelante en team runbooks. |
| OF-07 | Hatchbox deployment guide (prescriptivo, 100+ lineas, UI fields) | nice-to-have | S | M | A(#11), D(#20) | Pareto: deployment.md 55 lineas (Vercel generico) | Patron: crear docs/operations-sop/vercel-deployment.md con campos UI exactos (equivalente Hatchbox para Vercel). |
| OF-08 | Pre-commit hooks (husky + lint-staged) | skip:ya-tenemos | N/A | M | D(#17) | Pareto: .husky/pre-commit con lint-staged | Pareto adelante. Build-new confia en CI post-push. |

---

## Skip list (con razones)

### skip:stack-incompatible

- **Rails session model + bcrypt** (CP-07): has_secure_password es Rails-only. Pareto usa Supabase Auth managed. No portable.
- **Inertia response rules / head :ok footgun** (CP-08): footgun es Inertia-specific. Next.js redirect() es explicito, no existe equivalent risk.
- **Inertia SSR toggle via ENV** (CP-09): Next.js SSR siempre activo. No hay decision que tomar.
- **CurrentAttributes global context** (CP-06): Rails request-level singleton. Pareto usa React Context + hooks (stack-appropriate equivalent).
- **Procfile.dev + Procfile.ssr** (CI-05): foreman/overmind es paradigma Unix process. Pareto usa turbo. No comparable.
- **Mobile CI matrix** (CI-06): en sentido inverso: build-new Rails-only no tiene mobile. No action para Pareto.
- **Form libraries Inertia useForm** (UI-05): Inertia.useForm requiere Inertia server adapter. Pareto usa react-hook-form + Zod (correcto para Next.js).
- **Folder structure app/javascript vs app/frontend** (DS-04): split es artefacto de Inertia + Rails + Vite. Pareto apps/web/ monolito es Next.js-correct.
- **Backend layer hierarchy** (B#16): build-new es Rails single-layer. No hay Edge Function / Route Handler distinction en Rails.
- **Rubocop con omakase preset** (D#14): Ruby linter. Pareto usa ESLint. No comparable; patron de "heredar preset opinionado" si es transferible (Pareto ya herece ESLint from @pareto/config).

### skip:ya-tenemos

- **CVA-based components** (Plan#15): Pareto usa shadcn que ya usa CVA internamente.
- **Data table pattern** (UI-04): Pareto components/data-table/ con filtering/sorting/pagination completo.
- **Modal/Sheet decision tree** (UI-06): Pareto tiene agent-os/standards/frontend/modal-sheet-drawer-patterns.md maduro.
- **.worktreeinclude para .env** (SE-03): Pareto tiene .worktreeinclude (caveat documentado en MEMORY: manual worktree requiere cp).
- **.env.example** (OF-04): Pareto apps/web/.env.example con 30+ lineas.
- **Fork guide + automation** (OF-05): Pareto docs/fork-guide.md + scripts/create-project.sh.
- **Operations SOP** (OF-06): Pareto 7 docs en operations-sop/ vs 1 en build-new.
- **Pre-commit hooks** (OF-08): Pareto .husky/pre-commit con lint-staged.
- **Dead code analysis** (D#18 knip.json): Pareto knip.json configurado.
- **Password validation max(72)** (CP-12): Pareto packages/validators tiene max(72) + whitespace refine.
- **Component naming PascalCase** (DS-06): ambos alineados con shadcn conventions.
- **Realtime by default** (B#10): Pareto tiene regla y standard; build-new carece de realtime.
- **Entity-hook SSOT** (B#11): Pareto adelante; build-new Rails-pattern es diferente.
- **Response shaping tiers** (B#15): Pareto tiene Ref/Summary/Detail pattern; build-new no tiene API layer.

---

## Reflection items (no son accion, son discusion)

- **PH-02: README vende vs CLAUDE.md construye**: Pareto podria dividir su README en "one-liner + features" y "developer guide". Pregunta: que audiencia lee el README de Pareto hoy?
- **PH-03: Monolitico vs distribuido**: hay un beneficio real de tener un CLAUDE.md monolitico para templates forkables? Cuando el forker empieza, quiere leer 1 archivo o navegar un ecosystem?
- **PH-04: Off-site docs**: Brian linkea buildermethods.com para context filosofico. Pareto todo adentro. Pregunta: deberia Pareto tener una landing page de docs para forkers?
- **PH-05: Blank slate vs batteries-included**: decision de posicionamiento. Si Pareto quiere capturar mercado de developers que vienen de build-new, debe ofrecer migration guide o perfil de docs Brian-compatible?
- **PH-06: Brian no incluye Agent OS en build-new**: interesante que el creador de AOS no lo incluye en su template publico. Posibles razones: (a) AOS es paid/enterprise, (b) considera AOS overhead para proyectos chicos, (c) build-new tiene un publico diferente (Rails dev, no NextJS). Pregunta: deberia Pareto promover su AOS integration como diferenciador?
- **CI-04: Conductor.json**: vale documentar Conductor como alternativa para equipos que ya usan esa herramienta? O es suficiente con worktrees?
- **DO-03: ADR density**: 95 ADRs en Pareto dan contexto pero pueden parecer overhead para forkers. Deberia Pareto tener un modo "fork-light" sin ADRs?

---

## Validacion contra Appendix A preliminar del plan

| # | Hallazgo Appendix A | Status | ID en synthesis | Notas |
|---|---|---|---|---|
| 1 | llms.txt convention | CONFIRMED | ST-01 | must-adopt; aparece en A+D |
| 2 | Per-worktree DB isolation | CONFIRMED | CP-01 | must-adopt; Agent B lo analizo en profundidad |
| 3 | SSR smoke test | CONFIRMED | CP-04 | must-adopt (escalado de should); gap critico para SEO drift |
| 4 | Mandatory page metadata | CONFIRMED | ST-02 | must-adopt; Agent A+B confirmaron gap |
| 5 | Design system live route | CONFIRMED | ST-04 | should-adopt; Agent A+C confirmaron |
| 6 | bm-* generator markers | CONFIRMED | ST-03 | should-adopt; Agent A+C confirmaron |
| 7 | Date-based CHANGELOG | CONFIRMED | DO-02 | nice-to-have; sin cambio de severity |
| 8 | Conductor.json | CONFIRMED | CI-04 | rebajado a reflection: Pareto worktrees es mas portable |
| 9 | CI con 5 jobs separados | CONFIRMED | CI-01 | should-adopt; sin cambio |
| 10 | Brakeman equivalent (security scanning CI) | CONFIRMED | SE-01 | must-adopt; Agent D escaló a CRITICO |
| 11 | allow_unauthenticated_access macro | CONFIRMED | CP-02 | nice-to-have; Next.js tiene alternativas parciales |
| 12 | CurrentAttributes session context | CONFIRMED | CP-06 | skip:stack-incompatible; Rails-only |
| 13 | Tailwind v4 + @theme | CONFIRMED | UI-01 | REFINED: Pareto YA esta en v4; solo comparar approaches |
| 14 | Bare semantic HTML (h1 sin utilities) | CONFIRMED | DS-01, ST-07 | must-adopt para bucket design-system; alto valor DRY |
| 15 | CVA-based components | CONFIRMED | skip:ya-tenemos | shadcn usa CVA; Pareto ya lo tiene |
| 16 | .env.example MISSING | CONFIRMED | OF-04 | skip:ya-tenemos; Pareto lo tiene |
| 17 | Procfile.dev + Procfile.ssr | CONFIRMED | CI-05 | skip:stack-incompatible; foreman-bound |
| 18 | Inertia footgun en CLAUDE.md | CONFIRMED | PH-01 | REFINED: patron transferible (footgun pedagogy) aunque Inertia-specific en origen |
| 19 | Hatchbox deployment guide | CONFIRMED | OF-07 | nice-to-have; patron transferible como Vercel-specific guide |
| 20 | Letter Opener email preview | CONFIRMED | OF-03 | nice-to-have; Plan lo marcó skip:ya-tenemos pero Resend dashboard no es equivalent; mantener como nice-to-have |
| 21 | Blank slate vs batteries-included | CONFIRMED | PH-05 | reflection; sin cambio |
| 22 | Brian no incluye Agent OS | CONFIRMED | PH-06 | reflection; sin cambio |

**Todos los 22 hallazgos preliminares estan presentes.** No hay ninguno SKIPPED sin razon. Hallazgos NUEVOS no listados en Appendix A que surgieron del analisis dimensional:

| NEW | Origen | ID | Razon de surgir |
|---|---|---|---|
| Vitest parallel workers | D(#13) | CI-03 | Agent D identificó; preliminary no lo habia capturado |
| Parameter logging sanitizer | B(#14)+D(#11) | CP-03/SE-02 | Agent B+D desde dos angulos (code + security) |
| Type-safe PageProps<T> generic | B(#7) | CP-10 | Agent B identificó patron de end-to-end typing |
| Rate limiting en auth endpoints | B(#19) | CP-05 | Agent B; no estaba en preliminary |
| @layer components para .btn/.badge | C(#11) | ST-08 | Agent C; complementa semantic HTML hallazgo |
| Responsive typography responsive via CSS clamp | C(#12) | DS-02 | Agent C; complementa DS-01 |

---

## Notas finales para Phase 4 (audit ecosystem)

### Clusters de hallazgos que sugieren el mismo cambio en Pareto

**Cluster SEO/Discovery (ST-01 + ST-02 + CP-04):** llms.txt + mandatory metadata + SSR smoke test son una triada. Una persona en Pareto deberia atacar los tres juntos. Implica: nuevo archivo /public/llms.txt, nueva rule o CI check para metadata, nuevo test en /test o /e2e. Puede ser 1 issue o 3 issues separados con mismo label.

**Cluster Logging Sanitization (CP-03 + SE-02):** mismo hallazgo desde codigo y security. Un solo artefacto: lib/logging/sanitizer.ts o middleware. 1 standard nuevo: global/log-sanitization. 1 ADR si se decide implementar (decision sobre que campos redactar por defecto).

**Cluster Design System DX (DS-01 + DS-02 + ST-04 + ST-08):** semantic HTML base + typography responsive + live route + @layer components. Son 4 cambios al globals.css + 1 nueva page en /admin. Pueden organizarse en una iteracion de polish-template o como un issue de design-system upgrade.

**Cluster CI Modernization (SE-01 + CI-01 + CI-02 + CI-03):** security scan + parallel jobs + system tests + vitest parallel. Todos tocan .github/workflows/. Un solo PR puede reorganizar web-ci.yml en 4-5 jobs paralelos + agregar security job + vitest --pool.

**Cluster Documentation Pedagogy (PH-01 + ST-03 + ST-05):** footgun pedagogy + generator markers + verification workflow son todos cambios a CLAUDE.md del proyecto. Pueden ir en un solo commit tipo docs(claude): add footgun patterns + bm-markers + verification workflow.

### Donde hay ADRs que actualizar

- **ADR-0022 (PostHog observability / logging strategy):** si se agrega log sanitizer, este ADR debe documentar la decision de que campos se redactan.
- **No ADR nuevo necesario** para llms.txt (es convencion de facto, no decision arquitectónica de Pareto).
- **ADR potencial nuevo** para: per-worktree Supabase isolation (es decision de dev infrastructure con implicaciones para onboarding); SSR smoke test (decision de testing strategy que extiende ADR de testing).

### Standards nuevos vs edits de existentes

**Standards NUEVOS probables (no cubiertos por ninguno existente):**
- `global/log-sanitization`: regla de que campos filtrar en logs de servidor (CP-03/SE-02)
- `global/mandatory-page-metadata`: regla de que atributos son required por pagina y como hacer CI gate (ST-02)
- `frontend/semantic-html-base-styling`: como usar @layer base para elementos h1-h6 sin utilities (DS-01)
- `supabase/worktree-db-isolation`: como configurar Supabase project-per-worktree en desarrollo local (CP-01)
- `ci-cd/security-scanning`: que herramientas usar, cuando correr, como reportar (SE-01)

**Edits a standards EXISTENTES probables:**
- `supabase/response-envelope.md`: agregar nota sobre SSR smoke test para validar que shape llega al HTML
- `frontend/design-first-workflow.md`: mencionar live design system route como herramienta de iteracion
- `global/testing-strategy.md`: agregar SSR integration test como tier (complementa P0/P1/P2)
- `frontend/admin-ui-patterns.md`: agregar referencia a /admin/design-system route como pattern recomendado

### Donde hay skills o rules que crear vs editar

**Rule NUEVA:**
- `mandatory-metadata.md`: auto-detects pages sin metadata export y surfacea como should-fix (similar a realtime-by-default.md en patron)

**Skill EDIT probable:**
- `/ship-feature`: agregar step de verificacion de SSR smoke test antes de release
- `/visual-qa`: podria integrar screenshot artifact capture en CI (actualmente es local)

**No new agents:** todos los hallazgos son standards/rules/code changes, no requieren agente nuevo.

---

## Casos dudosos (decisiones del sintetizador, no escaladas al usuario)

**DS-01 vs ST-07 (semantic HTML):** aparece como ST-07 en bucket standard (patron de como usarlo) y DS-01 en bucket design-system (que es el cambio concreto al CSS). Decision: DS-01 es el hallazgo primario (cambio concreto a globals.css), ST-07 es la reference para el standard escrito. Ambos se mantienen con IDs distintos por claridad; Phase 4 los tratara como 1 implementacion.

**CP-03 vs SE-02 (parameter logging):** mismo hallazgo visto desde code pattern (B#14) y security (D#11). Mantenidos en ambos buckets porque la accion es doble: crear lib/logging/sanitizer.ts (code-pattern) Y crear standard de seguridad (security). En Top 10 aparece bajo security.

**PH-01 (footgun pedagogy):** asignado a philosophy porque el cambio es de TONO en CLAUDE.md, no de codigo. La implementacion concreta (agregar seccion "known footguns") es un edit de docs pero el patron que exportamos es philosophical.

**OF-07 vs DO-01 (deployment guide):** mismo hallazgo en A(#11) y D(#20). Mergeado en OF-07 (onboarding-fork, porque el valor principal es para el fork experience) con referencia a DO-01. Phase 4 deberia mirarlo desde docs/ scope.

**CI-03 (vitest parallel):** asignado a ci-cd aunque vitest es testing. La accion concreta es agregar --pool=threads en turbo.json o package.json scripts, lo que es un cambio de CI config, no de test logic.
