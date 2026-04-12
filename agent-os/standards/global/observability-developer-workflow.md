# Observability Developer Workflow

Observability is not a post-launch afterthought — it integrates into every phase of development.

> **PostHog is opt-in.** All PostHog references in this standard apply only when `NEXT_PUBLIC_POSTHOG_KEY` is configured. Without it, DB logging (`lib/logging/`) is the self-contained baseline. See ADR-0022.

> **Analogia:** Como los sensores en un auto moderno — no los instalas despues de chocar. Vienen de fabrica: sensor de temperatura (monitoring), camara de reversa (testing), alerta de punto ciego (security), diagnostico OBD (debugging). Cada sensor tiene un momento donde es util.

## The Development Cycle

```
BUILD ──────→ REVIEW ──────→ TEST ──→ DEPLOY ──→ MONITOR
  ↑              ↑                                   │
  └── DEBUG ◄────┴──────────── DEBUG ◄───────────────┘
   (dev-time)   (review-time)         (production)
```

All observability goes through the centralized layer: `lib/observability/` (or equivalent).
Never import `posthog-js`, `posthog-node`, or `@sentry/*` directly outside that folder.

Available functions: `reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`, `isFeatureEnabled()`.

### Environment Awareness

Observability is **OFF by default in localhost** to prevent false positives during development. Set `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` (or `VITE_OBSERVABILITY_ENABLED=true`) to enable capture for AI testing or manual QA sessions.

All events are tagged with `environment: 'development' | 'preview' | 'production'`. Alert rules (email/Slack) should only fire for preview and production — configure in the PostHog/Sentry dashboard, not in code.

See `integrations/observability-environment` for the full standard.

---

## BUILD — Instrument Every Feature

Every new feature must include observability before it's considered complete.

```ts
// Async operations: try/catch with reportError
try {
  const result = await createOrder(data);
  trackEvent('order.created', { orderId: result.id });
} catch (error) {
  reportError(error, { source: 'checkout-form' });
  toast.error('Something went wrong. Please try again.');
}
```

### Checklist (every new feature)

- Async operations (API calls, mutations): try/catch with `reportError(error, { source: 'feature-name' })`
- Key user actions: `trackEvent('feature.action', { entityId })` for product analytics
- New routes: add `error.tsx` boundary that calls `reportError()`
- Gradual rollout: `isFeatureEnabled('flag-name')` from `lib/observability/flags`
- User identification: `identifyUser()` on login, `resetUser()` on logout (already in auth flow)

### DB logging (server-side, if lib/logging/ exists)

DB logging is the always-on baseline: owned data, no vendor dependency.

- Server catch blocks: `logError(source, message, context)` supplements `reportError()` with DB-queryable errors
- User mutations: `logAudit({ userId, action, entityType, entityId, beforeData, afterData })` for compliance-grade trail
- External API calls: `logIntegration({ service, direction, statusCode, requestSummary, durationMs })` for API observability
- Key business events: `logAnalytics({ userId, eventName, properties })` for DB-queryable metrics alongside PostHog

Check CLAUDE.md `## Logging Strategy` for project-specific enforcement levels.

### Event naming convention

```
domain.action — e.g., order.created, auth.failed, file.uploaded, search.executed
```

| Domain | Events |
|--------|--------|
| `auth` | `auth.login`, `auth.signup`, `auth.failed`, `auth.logout` |
| `order` | `order.created`, `order.paid`, `order.cancelled` |
| `file` | `file.uploaded`, `file.deleted` |
| `search` | `search.executed`, `search.empty_results` |
| `admin` | `admin.user_impersonated`, `admin.setting_changed` |

---

## REVIEW — Observability Checks by Review Type

When reviewing code (PR review, `/code-review`, `/frontend-review`, `/security-review`, `/performance-review`), verify observability at each level.

### Code review (observability checks)

- [ ] Catch blocks use `reportError()`, not `console.error()` alone
- [ ] Key user actions have `trackEvent()` calls
- [ ] No direct import of `posthog-js`/`posthog-node` outside `lib/observability/`
- [ ] Toast messages are user-friendly; errors go to `reportError()` server-side

### Security review (observability checks)

- [ ] Auth failures tracked: `trackEvent('auth.failed', { reason })` — NO email/password
- [ ] Permission violations tracked: `trackEvent('auth.permission_denied', { resource, userId })`
- [ ] Rate limit hits tracked: `trackEvent('rate_limit.hit', { endpoint })`
- [ ] Generic error to user + detailed `reportError()` server-side (never expose internals)
- [ ] "Invalid email" + "invalid password" combined into generic message (user enumeration prevention)

### Frontend review (observability checks)

- [ ] New routes have `error.tsx` boundary with `reportError()`
- [ ] Error states show user-friendly message + retry action, NOT raw error
- [ ] Loading/empty states exist (no blank screen during data fetch)

### Performance review (observability checks)

- [ ] No synchronous `trackEvent()` blocking user interactions
- [ ] No over-tracking (avoid tracking every keystroke, scroll, or mousemove)
- [ ] Dynamic imports for observability in non-critical paths

---

## TEST — Post-Deploy Verification

After deploying to staging, verify observability works before merging to main.

1. **Check PostHog** — open dashboard, filter last 5 minutes: confirm no new errors
2. **Trigger key actions** — exercise the feature, confirm events appear in PostHog Events tab
3. **Session replay** — if E2E fails and the cause isn't obvious, check session replay for the test user
4. **Error boundary** — intentionally trigger an error boundary, verify it appears in PostHog Error Tracking
5. **DB layer** — check `system_logs` table for any PL/pgSQL errors (PostHog can't capture these)

```ts
// Quick error verification in dev
import { reportError } from '@/lib/observability';
reportError(new Error('test-error'), { source: 'manual-test' });
// PostHog → Error Tracking → should appear within seconds
```

---

## MONITOR — Incident Detection

How to know something broke before users tell you.

- **Error spike** in PostHog Error Tracking → alert (email or Slack via PostHog webhook)
- **Session replay** of affected users → reproduce the issue visually
- **system_logs table** (DB layer) → check for PL/pgSQL errors that PostHog can't capture
- **Supabase Dashboard** → Edge Function errors, DB connection pool utilization

---

## DEBUG — Transversal (3 Moments)

Debug is not a single phase — it happens during BUILD, REVIEW, and after MONITOR.

### Dev-time debug (during BUILD)

- Console + PostHog dev environment for immediate error feedback
- `reportError()` in catch blocks → error appears in PostHog within seconds
- Check PostHog Error Tracking for stack trace + user context

### Review-time debug (during REVIEW)

- Reviewer uses PostHog MCP via Claude Code to query error context
- "Query PostHog for errors in feature X" → Claude gets stack trace, frequency, affected users
- Review session replay to understand how the bug manifests

### Production debug (from MONITOR)

1. Error spike appears in PostHog
2. Filter by error → get stack trace + session replay link
3. Open Claude Code: "Query PostHog MCP for error [name/id]"
4. Claude retrieves: stack trace, frequency, affected users, session replay
5. Claude proposes fix with full context
6. Implement → test → deploy → verify error resolved in PostHog

See `docs/infrastructure/posthog/README.md` for MCP setup.

---

## Rules

- **Every feature needs observability** — `reportError()` in async, `trackEvent()` for key actions, error boundary for routes
- **Review includes observability** — 4 sub-reviews: code, security, frontend, performance
- **Post-deploy: check PostHog** — no new errors before merging staging → main
- **Debug is transversal** — use PostHog at dev-time, review-time, and production
- **Never track PII** — no emails, passwords, tokens in events. Use userId (UUID) only
- **`lib/observability/` is the only entry point** — no direct PostHog/Sentry imports elsewhere
- **Event naming: `domain.action`** — lowercase, dot-separated, past tense for completed actions
- See also: `feature-development-workflow` for the full development cycle
- See also: `ai-code-review-checklist` for the full review checklist
- See also: `testing-strategy` for testing patterns
- See also: `security-first` for the 3-layer security model
- See also: `logging-observability` for structured logging and log levels
- See also: `error-sanitization` for what to log and what not to
