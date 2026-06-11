---
TITLE: Observability Developer Workflow
AI_CONTEXT: Load when deploying features, reviewing PRs with observability coverage, debugging production errors, or setting up PostHog. Covers BUILD, REVIEW, post-deploy VERIFY, MONITOR, and DEBUG phases.
DEPENDENCIES:
  - ./smoke-test-post-deploy.md
TECH: [global, nextjs, supabase, posthog]
---

# Observability Developer Workflow

> PostHog is opt-in. All PostHog references apply only when `NEXT_PUBLIC_POSTHOG_KEY` is configured. Without it, DB logging (`packages/*/src/lib/logging/`) is the always-on baseline. See ADR-0022.

Observability integrates into every development phase. Instrument first, ship second.

All observability goes through the centralized layer: `apps/web/lib/observability/` (or equivalent package path).
Never import `posthog-js`, `posthog-node`, or `@sentry/*` directly outside that folder.

Available functions: `reportError()`, `trackEvent()`, `identifyUser()`, `resetUser()`, `isFeatureEnabled()`.

---

## BUILD — instrument every feature

Every new feature includes observability before it is considered complete.

### Minimum instrumentation per feature

- [ ] Async operations: `try/catch` with `reportError(error, { source: 'feature-name' })`
- [ ] Key user actions: `trackEvent('domain.action', { entityId })`
- [ ] New routes: `apps/web/app/**/error.tsx` boundary that calls `reportError()`
- [ ] Gradual rollout: `isFeatureEnabled('flag-name')` from `apps/web/lib/observability/flags`
- [ ] User identification: `identifyUser()` on login, `resetUser()` on logout (already in auth flow)

### DB logging (server-side, always-on)

```typescript
// In server catch blocks
logError('feature-name', 'Error description', { userId, entityId })

// User mutations (compliance trail)
logAudit({ userId, action: 'entity.updated', entityType: 'order', entityId, beforeData, afterData })

// External API calls
logIntegration({ service: 'stripe', direction: 'outbound', statusCode: 200, requestSummary: 'charge', durationMs: 120 })

// Business events (DB-queryable alongside PostHog)
logAnalytics({ userId, eventName: 'order.created', properties: { amount, plan } })
```

### Event naming convention

`domain.action` — lowercase, dot-separated, past tense for completed actions.

| Domain | Examples |
|--------|---------|
| `auth` | `auth.login`, `auth.signup`, `auth.failed`, `auth.logout` |
| `order` | `order.created`, `order.paid`, `order.cancelled` |
| `file` | `file.uploaded`, `file.deleted` |
| `search` | `search.executed`, `search.empty_results` |
| `admin` | `admin.user_impersonated`, `admin.setting_changed` |

Never track PII in events. Use `userId` (UUID) only; never include email, password, or tokens.

### Environment awareness

Observability is OFF by default on localhost to prevent false positives. To enable for a QA session:

```bash
# apps/web/.env.local
NEXT_PUBLIC_OBSERVABILITY_ENABLED=true
```

Alert rules (email/Slack) should fire only for `preview` and `production` environments. Configure in the PostHog dashboard, not in code.

---

## REVIEW — observability checks per review type

When reviewing code (`/code-review`, `/frontend-review`, `/security-review`):

### Code review

- [ ] Catch blocks use `reportError()`, not `console.error()` alone
- [ ] Key user actions have `trackEvent()` calls
- [ ] No direct `posthog-js`/`posthog-node` import outside `apps/web/lib/observability/`
- [ ] Toast messages are user-friendly; raw errors go to `reportError()` server-side only

### Security review

- [ ] Auth failures tracked: `trackEvent('auth.failed', { reason })` — NO email/password in properties
- [ ] Permission violations tracked: `trackEvent('auth.permission_denied', { resource, userId })`
- [ ] Generic error to user + detailed `reportError()` server-side (never expose internals)
- [ ] "Invalid email" + "invalid password" combined into one generic message (prevents user enumeration)

### Frontend review

- [ ] New routes have `error.tsx` boundary with `reportError()`
- [ ] Error states show user-friendly message + retry action, NOT raw error
- [ ] Loading/empty states exist for every async operation

### Performance review

- [ ] No synchronous `trackEvent()` blocking user interactions
- [ ] No over-tracking (every keystroke, scroll, or mousemove is noise)
- [ ] Dynamic imports for observability in non-critical paths

---

## POST-DEPLOY VERIFY — confirm observability works after deploy

Run these steps after deploying to staging, before merging to main.

1. Open PostHog dashboard. Filter events to last 5 minutes. Confirm no new errors appear.
2. Exercise the feature manually. Confirm the expected `trackEvent` calls appear in PostHog Events tab within seconds.
3. Trigger an error boundary (temporarily throw in a route). Verify it appears in PostHog Error Tracking.
4. Check `system_logs` table for any PL/pgSQL errors (PostHog cannot capture server-side DB errors):

```sql
-- Supabase SQL Editor
SELECT * FROM system_logs
WHERE level = 'error'
ORDER BY created_at DESC
LIMIT 20;
```

5. Check Supabase Dashboard -> Edge Functions for any execution errors on recently deployed functions.

### Quick error verification

```typescript
// Paste into a server route temporarily, remove after verifying
import { reportError } from '@/lib/observability';
reportError(new Error('test-error'), { source: 'manual-deploy-test' });
// PostHog -> Error Tracking -> should appear within seconds
```

---

## MONITOR — incident detection

Signals that indicate something broke before users report it:

| Signal | Where | Action |
|--------|-------|--------|
| Error spike | PostHog Error Tracking | Investigate; set up alert to trigger email/Slack |
| Session replay of affected user | PostHog Sessions | Reproduce issue visually |
| PL/pgSQL errors | `system_logs` table | Query with SQL Editor; PostHog cannot capture these |
| Edge Function errors | Supabase Dashboard -> Edge Functions | Check logs per function |
| DB connection pool > 80% | Supabase Dashboard -> Reports -> Database | Optimize queries or increase pool |

---

## DEBUG — three moments

### Dev-time (during BUILD)

- `reportError()` in catch blocks -> error appears in PostHog within seconds when observability is enabled locally
- Check PostHog Error Tracking for stack trace + user context
- Toggle `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` in `.env.local` for a debug session

### Review-time (during REVIEW)

- Query PostHog for errors in the feature under review
- Open session replay to understand how the bug manifests
- PostHog MCP: "Query PostHog for errors in feature X" gives stack trace, frequency, affected users

### Production (from MONITOR)

1. Error spike appears in PostHog Error Tracking
2. Filter by error name -> get stack trace + session replay link
3. Retrieve full context via PostHog MCP or dashboard
4. Implement fix -> test locally -> deploy -> verify error resolved in PostHog
5. Add regression test covering the failure path

PostHog MCP setup: `docs/infrastructure/posthog/README.md`

---

## Rules

- Every feature needs observability before it ships: `reportError()` in async, `trackEvent()` for key actions, `error.tsx` for routes
- Post-deploy: verify PostHog shows no new errors before merging staging -> main
- `apps/web/lib/observability/` is the only entry point — no direct PostHog or Sentry imports elsewhere
- Never track PII in events: `userId` (UUID) only, never email/password/token
- DB logging (`logError()`) is mandatory in all server `try/catch` blocks regardless of PostHog configuration
