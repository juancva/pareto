# Feature Development Workflow

Full development cycle: BUILD → REVIEW → TEST → DEPLOY → MONITOR, with DEBUG as a transversal activity.

> **Analogia:** Como construir una casa — primero los cimientos (DB), luego la estructura (API), luego las paredes (componentes), y al final la pintura (UI states). Pero la casa no esta lista cuando se pinta: necesita inspeccion (REVIEW), pruebas de plomeria y electricidad (TEST), entrega de llaves (DEPLOY), y mantenimiento continuo (MONITOR). Si algo se rompe en cualquier momento, lo reparas (DEBUG).

## The Development Cycle

```
BUILD ──────→ REVIEW ──────→ TEST ──→ DEPLOY ──→ MONITOR
  ↑              ↑                                   │
  └── DEBUG ◄────┴──────────── DEBUG ◄───────────────┘
   (dev-time)   (review-time)         (production)
```

BUILD is the most detailed phase (bottom-up implementation). Phases 2-5 are process checklists that reference specialized standards.

---

## Phase 1: BUILD

Build features DB → API → hook → component → states → observability → tests. Never start with the component.

### Build order

```
Database (schema + migration)
  → API layer (RPC / Edge Function)
    → React Query hook
      → Component / Page
        → UI states (loading, error, empty, success)
          → Observability (reportError, trackEvent, error boundary)
            → Tests → PR
```

### Layer checklist

#### Database
- Create migration: `pnpm supabase migration new feature_name`
- Audit fields on all tables (`created_at/by`, `updated_at/by`, `deleted_at/by`)
- RLS policies (one per operation)
- Indexes on RLS columns and frequently queried columns
- Generate types: `pnpm supabase gen types typescript --local > src/types/database.ts`

#### API layer
- RPC function (public data) or Edge Function (external services)
- Input validation with Zod
- Consistent response: `{ data, error, count? }`
- Guard clauses, fail fast, error codes

#### React Query hook
- Query key from factory: `featureKeys.list()`, `featureKeys.detail(id)`
- Transform at hook boundary (DTO → UI model)
- Appropriate staleTime tier
- Mutations: invalidate related queries on success

#### Component
- Max 150 lines per component
- Split container (data) / presentational (UI)
- No business logic in components — use hooks

#### UI states
- Loading (skeleton or spinner)
- Error (message + retry button)
- Empty (helpful message + CTA)
- Success (data rendered)
- Form: field-level + form-level errors, disabled submit while pending

#### Observability
- Async ops (API calls, mutations): try/catch with `reportError(error, { source: 'feature-name' })`
- Key user actions: `trackEvent('feature.action', { entityId })` for product analytics
- New routes: add `error.tsx` boundary that calls `reportError()`
- Gradual rollout: `isFeatureEnabled('flag-name')` from `lib/observability/flags`

### Where does this go?

| What | Where |
|------|-------|
| Table schema + RLS | `supabase/migrations/` |
| Edge Function | `supabase/functions/` |
| DB types | `src/types/database.ts` (auto-generated) |
| Zod schema | `src/lib/validations/` or `src/schemas/` |
| React Query hook | `src/hooks/` or `src/features/[name]/hooks/` |
| Component | `src/features/[name]/` or `src/components/` |
| Page | `src/app/` (Next.js) or `src/pages/` (Vite) |
| Tests | Colocated `.test.ts` or `tests/e2e/` |

---

## Phase 2: REVIEW

After BUILD, review before merging. Review catches issues that are cheaper to fix now than after deploy.

### Self-review (before opening PR)
- Run through `ai-code-review-checklist` — 3-second scan + full checklist
- Run linter and type-check: `pnpm lint && pnpm build`
- Verify all 4 UI states work (loading, error, empty, success)

### PR description
- What changed and why (link to ticket/issue)
- How to test (steps to reproduce)
- Screenshots/recordings for UI changes
- Breaking changes or migration notes

### 4 review dimensions

| Dimension | What to check | Standard |
|-----------|--------------|----------|
| **Code** | Logic, types, patterns, KISS > YAGNI > DRY | `ai-code-review-checklist`, `code-quality` |
| **Security** | Auth, RLS, input validation, secrets | `security-first`, `server-actions-security` |
| **Frontend** | A11y, responsive, states, design system | `accessibility-baseline`, `async-ui-states` |
| **Performance** | Queries, bundle, caching, N+1 | `performance-basics`, `query-anti-patterns` |

### Observability review
- See `observability-developer-workflow` (REVIEW section) for 4 sub-checklists

### Full review gate (mandatory pre-merge)

**Run `/full-review-loop` before every PR merge.** This is non-negotiable for feature branches. Skip only with explicit justification (copy-only, config-only, single-file trivial patch).

**Why this matters (incident data, 2026-05-17):** Mobile Parity Week skipped `/full-review-loop` on 8 consecutive PRs. Retroactive review surfaced 2 critical bugs (cursor pagination race, htmlparser2 attribute mis-attribution) + 7 should-fix items. Resolution cost: 1 extra branch, 1 extra PR, 3 Linear tickets, ~3h. All would have been caught pre-merge.

**Tier selection** (read from phase `review_tier` in plan.md, or infer):
- `light`: `/full-review` one-shot (single-pass, no loop). Trivial changes, no risk keywords.
- `medium`: `/full-review-loop --max 2`. Multi-file, ≤1 risk domain.
- `heavy`: `/full-review-loop --max 3`. Auth, payments, RLS, migrations, webhooks, billing.

**Also mandatory:** run `/update-docs` (Phase 5.7 for template projects) within the same session as the merge. Skipping `/update-docs` Phase 5.7 for 6 weeks caused `docs/product/template-capabilities.md` drift: ADR count off by 17%, 5 missing hooks, 6 missing screens. Low cost per session; high cost compounded.

### Iterate
- Fix review feedback → push → re-review → approve

---

## Phase 3: TEST

### Pre-merge (CI)
- Unit tests + integration tests must pass — `ci-test-gates`
- TDD for: financial, auth, state transitions, webhooks — `testing-strategy`
- 80/20 for CRUD/UI: happy path + most likely error path

### Post-deploy to staging
- Deploy feature branch to staging/preview environment
- Manual smoke test: exercise the feature end-to-end
- Post-deploy verification: check PostHog for new errors — `observability-developer-workflow` (TEST section)

### E2E
- 3-5 critical flows in Playwright — `e2e-playwright-patterns`
- Page Object Model + `data-testid` + fast auth setup

---

## Phase 4: DEPLOY

### Promotion path
```
Feature branch → staging (auto-deploy) → verify → main → production
```
- Never deploy directly to production without staging verification
- Database migrations: classify risk (safe/caution/dangerous) before applying — `migration-safety`

### Feature flags
- Gradual rollout via `isFeatureEnabled()` — start at 10%, watch errors, ramp to 100%
- If error spike after enabling: disable flag immediately (instant rollback)
- Remove flag after full rollout is stable (1-2 weeks)

### Rollback strategy
- Feature flag: disable flag (instant, no redeploy)
- Code: revert PR and redeploy
- Database: never `DROP` in production without explicit authorization — additive migrations only

---

## Phase 5: MONITOR

### First 24 hours
- Watch error rates in PostHog — compare to baseline before deploy
- Verify tracking events appear for key user actions
- Check `system_logs` table for PL/pgSQL errors (DB layer)

### Ongoing
- Dashboards per feature: error rate, usage, performance
- Alerts on error spikes (PostHog webhook → email/Slack)
- See `observability-developer-workflow` (MONITOR section) for full checklist

---

## DEBUG (transversal)

Debug is not a phase — it happens during BUILD, REVIEW, and after MONITOR.

| Moment | When | Tools |
|--------|------|-------|
| **Dev-time** | During BUILD | Console, PostHog dev environment, `reportError()` |
| **Review-time** | During REVIEW | PostHog MCP via Claude Code for error context |
| **Production** | From MONITOR | Session replay, PostHog MCP → Claude proposes fix → verify |

See `observability-developer-workflow` (DEBUG section) for the full AI debugging loop.

---

## Rules

- **Full cycle** — BUILD → REVIEW → TEST → DEPLOY → MONITOR. Never skip REVIEW or TEST
- **Build bottom-up** — DB → API → hook → component → states → observability → tests
- **Generate types after migration** — never manually type DB schemas
- **One feature, one branch** — `feat/feature-name` from `dev`
- **Every feature needs all 4 states** — loading, error, empty, success
- **Self-review before PR** — run through `ai-code-review-checklist`
- **Staging before production** — always verify in staging first
- **Feature flags for risky rollouts** — disable flag = instant rollback
- **Monitor first 24h** — watch error rates after every deploy
- See also: `migration-safety`, `rls-pragmatic`, `rpc-first` for database layer
- See also: `query-key-factory`, `staletime-tiers` for React Query layer
- See also: `component-patterns`, `async-ui-states` for UI layer
- See also: `observability-developer-workflow` for observability at every phase
- See also: `testing-strategy` for what/how to test
- See also: `ai-code-review-checklist` for the review checklist
- See also: `git-workflow` for branching and commit conventions
