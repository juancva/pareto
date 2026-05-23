---
name: Secret Rotation Lifecycle
description: Periodic rotation schedule plus trigger-driven rotations for every secret in the stack (Supabase service role, JWT signing keys, Resend, OpenRouter, Stripe, OAuth client secrets). Zero-downtime two-key window. Incident, departure, and CVE rotations override the schedule.
domain: global
tech: [global, supabase, stripe, resend, expo, vercel]
status: active
---

# Secret Rotation Lifecycle

## Why this exists

Long-lived secrets are a slow-burning compromise: they survive employee departures, accidental log leaks, screenshot exfiltrations, and CI snapshots. Without a written rotation schedule, secrets last forever; without a documented rotation process, the team rotates only after a breach and discovers the call-site fan-out is bigger than they thought.

This standard does two things: it pins a periodic rotation cadence per secret type AND it enumerates trigger events that override the schedule. The two-key overlap window is the mechanism that keeps rotations zero-downtime; without it, every rotation is a maintenance window.

## Trigger

Apply when:

- Onboarding a new secret-bearing service (Stripe, Twilio, SendGrid, RevenueCat, etc.).
- Rotating an existing secret per the schedule below.
- Any of the override events fires (see Trigger Events).
- A fork inherits this standard at first-deploy time (initialize rotation timestamps).

## Rule

### Periodic schedule

| Secret | Cadence | Where it lives |
|--------|---------|----------------|
| `SUPABASE_SERVICE_ROLE_KEY` | 90 days | Vercel env (server), Supabase Dashboard, Edge Function secrets |
| Supabase JWT signing key | 180 days (Supabase managed rotation) | Supabase Dashboard |
| `RESEND_API_KEY` | 90 days | Vercel env, Edge Function secrets (`supabase secrets set`) |
| `OPENROUTER_API_KEY` | 90 days | Vercel env, Edge Function secrets |
| Stripe restricted keys | 90 days | Vercel env (server only), Stripe Dashboard |
| Stripe webhook signing secrets | 180 days (or on endpoint change) | Vercel env, Edge Function secrets |
| OAuth client secrets (Google, Apple, GitHub) | 365 days (or sooner per provider) | Supabase Dashboard, Vercel env |
| `JWT_SECRET` / signing keys for app-issued tokens | 180 days | Vercel env |
| Database connection passwords (if direct conn used) | 90 days | Connection pool config, secret manager |
| `CI_DEPLOY_TOKEN` / GitHub Actions secrets | 90 days | GitHub Settings -> Secrets |

If a secret is not in this table, add it before deploying. Unlisted = unmanaged.

### Two-key window (mandatory for zero-downtime)

For any rotation, follow these four phases:

1. **Generate** the new secret. Do NOT replace the old one yet.
2. **Propagate** the new secret to every consumer (Vercel env, Supabase Dashboard secrets, Edge Function secrets, GitHub Actions). Trigger a redeploy where required.
3. **Verify** the new secret is in use by every consumer. For Supabase: `supabase secrets list --project-ref <ref>` shows the new value-hash. For Vercel: `vercel env pull --environment production` shows the new value. For Stripe restricted keys: dashboard rolling key page shows the new key as active.
4. **Revoke** the old secret. ONLY after step 3 confirms full propagation. Stripe / Resend / OpenRouter dashboards have a one-click revoke; revoke immediately at this step.

The window between steps 1 and 4 (both keys valid) MUST be 24h-72h: short enough to limit attacker exposure, long enough for cache invalidation, edge function cold starts, and CDN propagation.

Document each rotation in `docs/operations-sop/secret-rotation-log.md` (date, secret, who rotated, reason, two-key window duration).

### Trigger events (override schedule, rotate immediately)

| Event | Action |
|-------|--------|
| Suspected compromise (log leak, screenshot, mis-pasted Slack message) | Rotate within 1h |
| Employee or contractor offboarding | Rotate all secrets they had access to within 24h |
| CVE >= 7.0 on a dep that handles secrets (`@supabase/ssr`, `stripe`, OAuth client lib) | Rotate within 24h |
| Secret found in a public commit / branch (git history sweep) | Rotate within 1h + scrub history (`git filter-repo`) + force-push notification to team |
| Webhook endpoint URL changes | Rotate webhook signing secret in the same change |
| Supabase project migration (squash to fresh project) | Rotate JWT signing keys at cutover |
| Suspicious dashboard activity (failed admin login bursts, unknown IPs) | Rotate within 24h + audit logs |

## Anti-patterns to flag

- "We rotate when we remember to". The schedule is the mechanism; remembering is not.
- One-key rotation (delete-then-create). Causes downtime; the two-key window exists to prevent this.
- Rotating a secret without propagating to ALL consumers. The mobile app reading from EAS Secrets is a common miss for forks.
- A secret in `.env.example` with a real value (anti-pattern crosses-ref: `vendor-placeholder-strings`). `.env.example` MUST contain only `<FILL_IN>` or empty strings.
- A rotation log entry without the two-key window duration. The duration is the auditable evidence the rotation was zero-downtime.
- Webhook signing secret rotated WITHOUT verifying the new endpoint URL is signed by the new secret. The signature mismatch is silent: the webhook returns 200 but the payload is dropped.
- Stripe live mode key in `.env.local` for dev work. Use test mode locally; live mode lives only in prod env.

## Verification

```bash
# Find rotation log
test -f docs/operations-sop/secret-rotation-log.md \
  || { echo "FAIL: no rotation log"; exit 1; }

# Last rotation per secret should be within cadence
awk '/SUPABASE_SERVICE_ROLE_KEY/{print $1}' docs/operations-sop/secret-rotation-log.md \
  | tail -1 \
  | xargs -I {} bash -c '[[ $(date -j -f "%Y-%m-%d" {} +%s 2>/dev/null) -gt $(date -v-90d +%s) ]] || { echo "FAIL: SUPABASE_SERVICE_ROLE_KEY rotation overdue"; exit 1; }'

# Secrets present in Supabase + Vercel
supabase secrets list --project-ref "$SUPABASE_PROJECT_REF" | grep -qE '^(ALLOWED_ORIGINS|RESEND_API_KEY|OPENROUTER_API_KEY)$' \
  || { echo "FAIL: Supabase secrets missing"; exit 1; }

# No live Stripe key in dev env
grep -nE 'STRIPE_SECRET_KEY=sk_live_' apps/web/.env.local 2>/dev/null \
  && { echo "FAIL: Stripe live key in .env.local"; exit 1; }

# .env.example contains no real values
grep -vE '^(#|$)' apps/web/.env.example \
  | grep -vE '=(\s*$|<FILL_IN>|<.*>|\"\")' \
  && { echo "FAIL: .env.example contains real values"; exit 1; }
```

## Rotation runbook template (paste into operations SOP)

```markdown
## Rotating SUPABASE_SERVICE_ROLE_KEY

1. Generate new key: Supabase Dashboard -> Project Settings -> API -> Reset service role key (creates a new key, old key still works for grace period).
2. Update Vercel env: `vercel env add SUPABASE_SERVICE_ROLE_KEY production` (paste new value). Repeat for `preview` and `development`.
3. Update Edge Function secrets: `supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<new> --project-ref <ref>`.
4. Trigger redeploy: `vercel --prod`. Wait for build to complete.
5. Verify: hit a known service-role-only endpoint; confirm 200.
6. Revoke old key: Supabase Dashboard -> revoke. Confirm revocation.
7. Log: append entry to `docs/operations-sop/secret-rotation-log.md` with timestamps for steps 1, 4, 6 (two-key window = 6 timestamp - 1 timestamp).
```

## Cross-references

- Sister standard: `agent-os/standards/global/dependency-audit-discipline.md` (secrets are part of the supply chain; rotation aligns with audit cadence)
- Sister standard: `agent-os/standards/global/pre-fork-security-checklist.md` (item 1: ALLOWED_ORIGINS; item 3: RESEND_FROM_EMAIL; item 4: OPENROUTER_API_KEY all rotate per this schedule)
- Sister standard: `agent-os/standards/global/vendor-placeholder-strings.md` (`.env.example` placeholder rule shared with this standard)
- Skill: `/gcp-secrets` for Google Cloud-hosted secrets (separate provider, same rotation discipline)
- Memory: `production-launch-checklist.md` (Supabase Dashboard production settings)
