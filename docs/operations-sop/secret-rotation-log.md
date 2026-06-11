---
TITLE: Secret Rotation Log
AI_CONTEXT: Load when rotating any secret, checking rotation cadence, or auditing secret hygiene. This file is both the rotation procedure and the append-only log.
DEPENDENCIES:
  - ./pre-fork-security-checklist.md
TECH: [global, supabase, stripe, resend, vercel]
---

# Secret Rotation Log

This file serves two purposes:
1. **Procedure** — how to rotate each secret type (schedule, steps, zero-downtime window).
2. **Log** — append-only record of every rotation event (date, who, reason, window duration).

## Rotation schedule

| Secret | Cadence | Where it lives |
|--------|---------|----------------|
| `SUPABASE_SERVICE_ROLE_KEY` | 90 days | Vercel env (server), Edge Function secrets |
| Supabase JWT signing key | 180 days (Supabase managed) | Supabase Dashboard |
| `RESEND_API_KEY` | 90 days | Vercel env, Edge Function secrets |
| `OPENROUTER_API_KEY` | 90 days | Vercel env, Edge Function secrets |
| Stripe restricted keys | 90 days | Vercel env (server only), Stripe Dashboard |
| Stripe webhook signing secrets | 180 days (or on endpoint URL change) | Vercel env, Edge Function secrets |
| OAuth client secrets (Google, Apple, GitHub) | 365 days (or sooner per provider) | Supabase Dashboard, Vercel env |
| `JWT_SECRET` / app-issued token signing keys | 180 days | Vercel env |
| `CI_DEPLOY_TOKEN` / GitHub Actions secrets | 90 days | GitHub Settings -> Secrets |

If a secret is not in this table, add it before deploying. Unlisted = unmanaged.

## Trigger events (override schedule — rotate immediately)

| Event | Required action |
|-------|-----------------|
| Suspected compromise (log leak, screenshot, mis-pasted Slack message) | Rotate within 1h |
| Employee or contractor offboarding | Rotate all secrets they had access to within 24h |
| CVE >= 7.0 on a dep that handles secrets (`@supabase/ssr`, `stripe`, OAuth client lib) | Rotate within 24h |
| Secret found in a public commit or branch | Rotate within 1h + scrub history (`git filter-repo`) + notify team |
| Webhook endpoint URL changes | Rotate webhook signing secret in the same change |
| Supabase project migration (squash to fresh project) | Rotate JWT signing keys at cutover |
| Suspicious dashboard activity (failed admin login bursts, unknown IPs) | Rotate within 24h + review audit logs |

## Zero-downtime rotation procedure (four phases, mandatory)

For any rotation:

1. **Generate** the new secret. Do NOT replace the old one yet.
2. **Propagate** the new secret to every consumer:
   - Vercel: `vercel env add SECRET_NAME production` (repeat for `preview` and `development`)
   - Edge Functions: `supabase secrets set SECRET_NAME=<new> --project-ref <ref>`
   - GitHub Actions: update in GitHub Settings -> Secrets
   - Trigger a redeploy where required: `vercel --prod`
3. **Verify** the new secret is in use by every consumer:
   - Supabase: `supabase secrets list --project-ref <ref>` shows the new value
   - Vercel: `vercel env pull --environment production` shows the new value
   - Hit a known endpoint that exercises the secret; confirm 200
4. **Revoke** the old secret ONLY after step 3 confirms full propagation.
   - Stripe / Resend / OpenRouter dashboards have a one-click revoke
   - Revoke immediately at this step — do not delay

The window between steps 1 and 4 MUST be 24h-72h: short enough to limit attacker exposure, long enough for cache invalidation and edge function cold starts.

## Runbook: rotate SUPABASE_SERVICE_ROLE_KEY

```bash
# Step 1: Generate new key
# Supabase Dashboard -> Project Settings -> API -> Reset service role key
# (Creates a new key; old key still works during grace period)

# Step 2a: Update Vercel env
vercel env add SUPABASE_SERVICE_ROLE_KEY production   # paste new value
vercel env add SUPABASE_SERVICE_ROLE_KEY preview
vercel env add SUPABASE_SERVICE_ROLE_KEY development

# Step 2b: Update Edge Function secrets
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<new> --project-ref <ref>

# Step 2c: Trigger redeploy
vercel --prod

# Step 3: Verify
# Hit a service-role-only endpoint; confirm 200.
# Check: supabase secrets list --project-ref <ref>

# Step 4: Revoke old key
# Supabase Dashboard -> revoke the old key.

# Step 5: Log the rotation below (append a row to the log table)
```

## Anti-patterns

- "We rotate when we remember to." The schedule is the mechanism.
- One-key rotation (delete-then-create). Causes downtime; the two-key window exists to prevent this.
- Rotating without propagating to ALL consumers. The mobile app reading from EAS Secrets is a common miss for forks.
- A rotation log entry without the two-key window duration.
- Webhook signing secret rotated WITHOUT verifying the new URL is signed by the new secret. Mismatch is silent: webhook returns 200 but payload is dropped.
- Stripe live mode key in `apps/web/.env.local` for dev work. Use test mode locally.

## Verification

```bash
# Rotation log exists
test -f docs/operations-sop/secret-rotation-log.md \
  || { echo "FAIL: no rotation log"; exit 1; }

# No live Stripe key in dev env
grep -nE 'STRIPE_SECRET_KEY=sk_live_' apps/web/.env.local 2>/dev/null \
  && { echo "FAIL: Stripe live key in .env.local"; exit 1; } || true

# .env.example contains no real values
grep -vE '^(#|$)' apps/web/.env.example \
  | grep -vE '=(\s*$|<FILL_IN>|<.*>|\"\")' \
  && { echo "FAIL: .env.example contains real values"; exit 1; } || true

# Supabase secrets present
supabase secrets list --project-ref "$SUPABASE_PROJECT_REF" \
  | grep -qE '^(ALLOWED_ORIGINS|RESEND_API_KEY|OPENROUTER_API_KEY)$' \
  || { echo "FAIL: Supabase secrets missing"; exit 1; }
```

---

## Rotation log

Append one row per rotation event. Never edit past rows.

| Date | Secret | Who | Reason | Two-key window | Notes |
|------|--------|-----|--------|----------------|-------|
| YYYY-MM-DD | SUPABASE_SERVICE_ROLE_KEY | — | initial setup | — | first deploy |
