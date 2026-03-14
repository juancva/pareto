# Observability Environment Gating

Every observability event must be tagged with its deployment environment. Localhost observability is OFF by default to prevent false positives during development.

## Four Deployment Contexts

| Context | Capture data? | Email alerts? | How to detect |
|---------|--------------|---------------|---------------|
| **localhost dev** (writing code) | NO | NO | `hostname === localhost` + no opt-in var |
| **localhost testing** (AI/manual QA) | YES | NO | `hostname === localhost` + `OBSERVABILITY_ENABLED=true` |
| **preview/QA** (branch deploys) | YES | YES | `VERCEL_ENV=preview` or equivalent |
| **production** | YES | YES | `VERCEL_ENV=production` or `NODE_ENV=production` |

## Environment Detection

```ts
// BAD — no environment awareness, localhost pollutes production data
posthog.init(key, { api_host: host });

// GOOD — gated + tagged
if (!isObservabilityEnabled()) return;
posthog.init(key, { api_host: host });
posthog.register({ environment: getEnvironment() });
```

### `getEnvironment()` contract

Returns `'development' | 'preview' | 'production'`.

**Client-side:** `localhost` or `127.0.0.1` → `development`. Otherwise defer to server logic.
**Server-side:** Check `VERCEL_ENV` (or platform equivalent) first, then fall back to `NODE_ENV`.

### `isObservabilityEnabled()` contract

Returns `false` when `environment === 'development'` AND `OBSERVABILITY_ENABLED` env var is not `'true'`.
Returns `true` for preview and production — always.

## Opt-in for localhost testing

```bash
# .env.local — uncomment when running AI testing or manual QA
# NEXT_PUBLIC_OBSERVABILITY_ENABLED=true    # Next.js
# VITE_OBSERVABILITY_ENABLED=true           # Vite
```

AI testing scripts (`claude --chrome`, `/visual-qa`, Playwright) should document that this var must be set for observability data to flow.

## Environment tagging

Every event sent to PostHog or Sentry MUST include the `environment` property.

- **PostHog client:** `posthog.register({ environment })` — applies to all subsequent events
- **PostHog server:** Include `environment` in the `properties` object of every `capture()` call
- **Sentry:** Pass `environment` in `Sentry.init({ environment })` — Sentry handles this natively

## Alert rules (dashboard config, not code)

Both PostHog and Sentry can send email/Slack alerts. Configure in their dashboards to filter out localhost noise.

### PostHog alerts

PostHog sends alerts via **Subscriptions** (on insights/dashboards) and **Actions** (on specific events).

1. **Error spike alert:** Create an Insight (e.g., "Errors last 24h") filtered by `environment != development`. Add a Subscription (email/Slack) with threshold.
2. **Action-based alert:** Create an Action for critical events (e.g., `auth.failed`, `payment.failed`). Add filter `environment != development`. Set up webhook or email notification.
3. **Dashboard subscription:** Subscribe to a dashboard filtered by `environment IN (preview, production)` for periodic email digests.

### Sentry alerts

Sentry sends email alerts by default on every new error.

1. Go to **Settings > Alerts > Alert Rules**
2. Edit or create rule, add condition: **"The event's environment is not equal to development"**
3. This keeps preview + production alerts active while silencing localhost

### General rule

- **Email/Slack alerts:** Filter to `environment IN ('preview', 'production')` in both platforms
- **Development events:** Visible in dashboard for debugging, but never trigger alerts
- **Configure in dashboard, not in code** — alert thresholds and channels are operational config, not app logic

## Vite / React projects (non-Next.js)

Same pattern, different env var prefix:
- `import.meta.env.VITE_OBSERVABILITY_ENABLED` instead of `process.env.NEXT_PUBLIC_OBSERVABILITY_ENABLED`
- `import.meta.env.MODE` instead of `process.env.NODE_ENV`
- Sentry's `environment` option: use `import.meta.env.MODE`

## Edge Functions (Supabase/Deno)

- Read `ENVIRONMENT` from `Deno.env.get('ENVIRONMENT')` — must be explicitly set in Supabase secrets per environment
- Default to `'development'` if not set (safe: no alerts fire)
- Set `ENVIRONMENT=production` in production Supabase project secrets

## Rules

- **Environment tag is mandatory** — every PostHog event and Sentry error must include `environment`
- **Localhost is silent by default** — no false positives during normal development
- **Opt-in for testing** — `OBSERVABILITY_ENABLED=true` enables capture on localhost
- **Alerts only on preview + production** — configure in dashboard, not in code
- **Edge Functions: set ENVIRONMENT explicitly** — it won't auto-detect
- See also: `global/observability-developer-workflow` for the full dev cycle
- See also: `global/env-management` for env var validation patterns
