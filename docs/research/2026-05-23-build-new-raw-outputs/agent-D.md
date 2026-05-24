# Agent D: Security, CI/CD, Testing, Deployment, Onboarding/Fork

## Hallazgos (23 total)

### HALLAZGO #1: Brakeman security scanning en CI vs falta en Pareto
- bucket: security
- severity: should-adopt (CRITICO: escalar a must-adopt)
- effort: S
- value: H
- citation: build-new/.github/workflows/ci.yml:9-21
- pareto_state: absent (Pareto web-ci.yml no tiene security scanning)
- description: Brakeman cubre SQLi, XSS, Mass Assignment, CSRF en Rails. Pareto deberia tener npm audit + CodeQL en CI.

### HALLAZGO #2: 5 jobs paralelos en CI build-new vs 1 job monolitico Pareto
- bucket: ci-cd
- severity: nice-to-have
- effort: M
- value: M
- citation: build-new/.github/workflows/ci.yml (scan_ruby, lint, typecheck, test, test_system)
- pareto_state: pareto/.github/workflows/web-ci.yml (1 job ci secuencial)
- description: Feedback mas rapido + fallos aislados con jobs separados. Pareto unifica todo (un fallo oculta los demas).

### HALLAZGO #3: System tests con Chrome headless + screenshot artifact on failure
- bucket: testing
- severity: should-adopt
- effort: M
- value: H
- citation: build-new/.github/workflows/ci.yml:106-159
- pareto_state: absent
- description: Build-new job test_system con setup-chrome, capybara, captura tmp/screenshots on failure. Pareto vitest solo unit.

### HALLAZGO #4: bin/setup script idempotente
- bucket: onboarding-fork
- severity: nice-to-have (PARETO ya tiene equivalente mas elaborado)
- effort: S
- value: H
- citation: build-new/bin/setup:1-33
- pareto_state: pareto/scripts/dev-start.sh (mas elaborado: Docker, Supabase, ports, inject keys)
- description: Pareto MAS ADELANTE aqui. Pareto detecta/instala; build-new asume.

### HALLAZGO #5: bin/dev con cascade detector (overmind -> hivemind -> foreman)
- bucket: onboarding-fork
- severity: nice-to-have
- effort: S
- value: M
- citation: build-new/bin/dev:1-24
- pareto_state: pareto package.json (npm scripts + turbo)
- description: Build-new permite developer choice; Pareto forza turbo. Build-new menos opinado.

### HALLAZGO #6: Procfile.dev vs Procfile.ssr bifurcacion
- bucket: ci-cd
- severity: skip:stack-incompatible
- effort: S
- value: M
- citation: build-new/Procfile.dev (3 procs) + Procfile.ssr (4 procs)
- description: Stack-bound (foreman/overmind). Pareto usa turbo. No comparable.

### HALLAZGO #7: Conductor.json workspace orchestration
- bucket: ci-cd
- severity: reflection
- effort: L
- value: L
- citation: build-new/conductor.json:1-6
- pareto_state: pareto worktrees + .worktreeinclude
- description: Conductor requiere CLI adicional; worktrees es git native. Pareto mas portable.

### HALLAZGO #8: .worktreeinclude para .env + credentials
- bucket: security
- severity: skip:ya-tenemos
- effort: XS
- value: M
- citation: build-new/.worktreeinclude
- pareto_state: pareto/.worktreeinclude (confirmed)
- description: Ambos lo tienen. Pareto memory menciona "manual worktree requiere cp .env.local".

### HALLAZGO #9: llms.txt en triada robots.txt + sitemap.xml
- bucket: standard
- severity: should-adopt
- effort: XS
- value: M
- citation: build-new/public/llms.txt + robots.txt + config/sitemap.rb
- pareto_state: Pareto no tiene llms.txt; quiza robots.ts (Next.js)
- description: SEO + LLM crawler support. Pareto debe crear /public/llms.txt + sitemap dinamico documentado.

### HALLAZGO #10: CSP initializer (deshabilitado por defecto)
- bucket: security
- severity: nice-to-have
- effort: S
- value: L
- citation: build-new/config/initializers/content_security_policy.rb (todo comentado)
- pareto_state: absent (probable)
- description: CSP template aspiracional. Pareto memory menciona "CSP local dev gotcha" en next.config.ts.

### HALLAZGO #11: filter_parameters logging de sensibles
- bucket: security
- severity: should-adopt
- effort: S
- value: M
- citation: build-new/config/initializers/filter_parameter_logging.rb (passw, email, secret, token, _key, crypt, salt, otp, cvv, etc)
- pareto_state: absent (Next.js no loguea requests por defecto)
- description: Pareto deberia usar redact-sensitive-logs middleware o lib/logging sanitizer.

### HALLAZGO #12: letter_opener para email preview dev
- bucket: onboarding-fork
- severity: nice-to-have
- effort: S
- value: M
- citation: build-new/Gemfile (letter_opener + letter_opener_web)
- pareto_state: pareto/apps/web/.env.example (Resend config, no preview)
- description: Pareto usa Resend pero developer debe ir a dashboard. Patron transferible: usar @react-email/render con local preview server.

### HALLAZGO #13: Parallel test runner
- bucket: testing
- severity: should-adopt
- effort: XS
- value: H
- citation: build-new/test/test_helper.rb (parallelize(workers: :number_of_processors))
- pareto_state: absent en turbo.json
- description: Pareto deberia añadir vitest --parallel para CI speedup.

### HALLAZGO #14: .rubocop.yml inheritance from omakase preset
- bucket: standard
- severity: nice-to-have
- effort: XS
- value: M
- citation: build-new/.rubocop.yml:1-2 (inherit_gem)
- pareto_state: pareto eslint.config.js (no preset inheritance)
- description: Build-new mas cohesivo (Omakase); Pareto mas customizable.

### HALLAZGO #15: .gitignore: 42 lineas build-new vs 112 lineas Pareto
- bucket: standard
- severity: nice-to-have
- effort: XS
- value: L
- citation: file size diff
- description: Pareto gano complejidad por workspace (web+mobile+packages). Build-new single-app. Tradeoff arquitectura.

### HALLAZGO #16: .env.example MISSING en build-new, PRESENTE en Pareto
- bucket: standard
- severity: skip:ya-tenemos
- effort: XS
- value: M
- citation: build-new no tiene .env.example
- pareto_state: pareto/apps/web/.env.example (30+ lines)
- description: Pareto ADELANTE aqui. Build-new debe agregar.

### HALLAZGO #17: Pre-commit hooks: build-new AUSENTE, Pareto con husky+lint-staged
- bucket: ci-cd
- severity: skip:ya-tenemos
- effort: M
- value: M
- citation: build-new no .husky/
- pareto_state: pareto/.husky/pre-commit (lint-staged)
- description: Pareto ADELANTE. Pareto enforces pre-commit; build-new confia en CI post-push.

### HALLAZGO #18: knip.json para dead code analysis
- bucket: standard
- severity: skip:ya-tenemos
- effort: M
- value: M
- citation: build-new no menciona
- pareto_state: pareto/knip.json (configured)
- description: Pareto ADELANTE. Build-new acumularia dead code lentamente.

### HALLAZGO #19: Mobile CI matrix Pareto vs build-new sin mobile
- bucket: ci-cd
- severity: skip:stack-incompatible
- effort: L
- value: H
- citation: pareto/.github/workflows/mobile-*.yml (4 jobs)
- description: Build-new Rails-only. No comparable.

### HALLAZGO #20: Hatchbox deployment guide detallado
- bucket: deployment
- severity: should-adopt
- effort: S
- value: M
- citation: build-new/docs/hatchbox-deployment-guide.md (100+ lineas step-by-step)
- pareto_state: pareto/docs/operations-sop/deployment.md (55 lineas Vercel + Supabase generico)
- description: Build-new prescriptivo (Hatchbox-specific UI fields). Pareto mas portable pero menos hand-holding.

### HALLAZGO #21: Fork guide + automation: Pareto elaborate vs build-new absent
- bucket: onboarding-fork
- severity: skip:ya-tenemos
- effort: L
- value: H
- citation: pareto/docs/fork-guide.md (80+ lineas) + scripts/create-project.sh
- description: Pareto ADELANTE. Build-new fork manual (4 steps). Pareto fork: 1 comando + checklist.

### HALLAZGO #22: Operations SOP: Pareto 7 docs vs build-new 1 doc
- bucket: deployment
- severity: skip:ya-tenemos
- effort: M
- value: M
- citation: pareto/docs/operations-sop/ (7 .md: deployment, email, incident, local-setup, machine-setup, monitoring, tiptap)
- description: Pareto ADELANTE en team runbooks.

### HALLAZGO #23: No security scanning en Pareto CI (CRITICAL GAP)
- bucket: security
- severity: must-adopt
- effort: M
- value: H
- citation: pareto/web-ci.yml: lint, typecheck, test, build. NO npm audit, CodeQL, Snyk
- pareto_state: absent (zero security scanning en CI)
- description: GAP CRITICO. Pareto debe agregar: npm audit en CI, CodeQL workflow (GitHub native), o Snyk. Zero security scanning es inaceptable para template forkable.
