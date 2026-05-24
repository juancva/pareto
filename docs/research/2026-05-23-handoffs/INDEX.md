# Build-new Reverse Engineering Handoffs INDEX

> **Tracker para no perder los handoffs.** Actualiza status manualmente cuando completes cada uno (o cuando lo arranques en su propio thread).
>
> **Source report:** [docs/research/2026-05-23-build-new-reverse-engineering.md](../2026-05-23-build-new-reverse-engineering.md)
> **Audit:** Product-Minded Staff Engineer lens. 19 CORRECT / 13 MARGINAL / 16 WASTE / 2 REVERT applied today.
> **Created:** 2026-05-23

## Estado actual

| Total | Done | Pending | Canceled |
|---|---|---|---|
| 9 (originales) | 7 | 1 | 1 (06 admin-design-system-route REVERT) |

## Tabla de handoffs

| # | Handoff | Audit verdict | Wave | Status | PR | Effort | Risk |
|---|---|---|---|---|---|---|---|
| 01 | [security-scanning-ci](01-security-scanning-ci.md) | CORRECT | done | DONE | [#52](https://github.com/juancva/pareto/pull/52) | M | low |
| 02 | [worktree-db-isolation](02-worktree-db-isolation.md) | CORRECT | Wave 1 | DONE | [#57](https://github.com/juancva/pareto/pull/57) | M | medium (ADR required) |
| 03 | [ssr-smoke-test](03-ssr-smoke-test.md) | CORRECT | Wave 2 | DONE | [#58](https://github.com/juancva/pareto/pull/58) | M | low |
| 04 | [log-sanitizer](04-log-sanitizer.md) | CORRECT | Wave 1 | DONE | [#54](https://github.com/juancva/pareto/pull/54) | S-M | low |
| 05 | [semantic-html-base-styling](05-semantic-html-base-styling.md) | CORRECT | Wave 3 (single) | DONE | [#60](https://github.com/juancva/pareto/pull/60) | M | high (afecta UI completa, requiere visual QA) |
| 06 | ~~admin-design-system-route~~ | REVERT | - | CANCELED | - | - | Audit: solucion sin problema |
| 07 | [playwright-system-tests-ci](07-playwright-system-tests-ci.md) | MARGINAL | Wave 2 | DEFERRED (testsprite first) | - | M | low |
| 08 | [readme-redesign](08-readme-redesign.md) | MARGINAL | Wave 1 | DONE | [#53](https://github.com/juancva/pareto/pull/53) | S | low |
| 09 | [fork-light-profile](09-fork-light-profile.md) | CORRECT | Wave 1 | PARTIAL re-merge pending | [#56](https://github.com/juancva/pareto/pull/56) merged INDEX-only; 4 code commits orphan on branch | M | medium (ADR required) |

## Waves de paralelizacion

### Wave 1 (lanzables AHORA en paralelo, cero file collision)

| # | Handoff | Files owned |
|---|---|---|
| 02 | worktree-db-isolation | `scripts/dev-start.sh`, ADR new |
| ~~04~~ | ~~log-sanitizer~~ | DONE [#54](https://github.com/juancva/pareto/pull/54) |
| ~~08~~ | ~~readme-redesign~~ | DONE [#53](https://github.com/juancva/pareto/pull/53) |
| ~~09~~ | ~~fork-light-profile~~ | DONE [#56](https://github.com/juancva/pareto/pull/56) |

Como arrancar: solo queda 02 en Wave 1. Wave 1 esencialmente cerrada (3 de 4 mergeadas).

### Wave 2 (despues Wave 1 done, 2 paralelos)

| # | Handoff | Files owned |
|---|---|---|
| 03 | ssr-smoke-test | `apps/web/tests/integration/` |
| 07 | playwright-system-tests-ci | `.github/workflows/`, `apps/web/tests/e2e/`, `playwright.config.ts` |

### Wave 3 (single, alto riesgo UI)

| # | Handoff | Files owned |
|---|---|---|
| 05 | semantic-html-base-styling | `apps/web/app/globals.css` (afecta TODA la UI) |

Requiere visual QA loop antes de merge.

## Como NO perderlos

1. Este INDEX.md vive en git. Actualiza la columna Status manualmente cuando empieces o termines un handoff.
2. Cada handoff file (01-09) tiene su propia seccion "Prompt para el nuevo thread (copy-paste)" listo para usar.
3. Linear tickets opcional: si queres trackear en PM tambien, crear 7 issues PKO con title `[handoff] {slug}` linkeando al handoff file.

## Audit verdict legend

- CORRECT: vale la pena, alineado con audience SaaS/marketplace staff engineer
- MARGINAL: vale pero no urgente, podes postponer indefinido
- WASTE: no aplica al contexto Pareto (no entra a esta lista)
- REVERT: aplicado pero deberia salir (06 quedo CANCELED por esta razon)

## Decisiones cluster ESCALATE (resolved 2026-05-23 via /decide-for-me aggressive)

- PH-02 (README split) -> YES -> Handoff #08
- PH-03 (CLAUDE.md distributed) -> YES status quo -> NO ACTION
- PH-04 (off-site docs) -> NO -> NO ACTION
- PH-05 (batteries + fork-light) -> YES ambos -> Handoff #08 + #09
- PH-06 (AOS como diferenciador) -> YES strong -> Handoff #08
- CI-04 (Conductor docs) -> NO -> NO ACTION
- DO-03 (fork-light sin ADRs) -> YES -> Handoff #09

Detalles en `~/.claude/projects/-Users-juancamilovasquezardila-code-pareto/memory/escalate-decisions-build-new-2026-05-23.md`.
