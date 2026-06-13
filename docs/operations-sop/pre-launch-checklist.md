---
TITLE: Pre-Launch Checklist
AI_CONTEXT: Load when preparing a production deployment. Run every item before first non-local deploy.
DEPENDENCIES:
  - ./smoke-test-post-deploy.md
  - ./pre-fork-security-checklist.md
TECH: [global, supabase, nextjs, vercel, stripe, resend]
---

# Pre-Launch Checklist

Run this complete checklist before every production deployment. No exceptions.

## Common mistakes

```
BAD: Deploying with test Stripe keys (sk_test_* in production)
GOOD: Live keys verified in env vars (sk_live_*)

BAD: RLS disabled on user-data tables ("I'll add it later")
GOOD: RLS enabled and tested — user A cannot see user B's data

BAD: Testing only on desktop Chrome
GOOD: Tested on real mobile device + incognito browser
```

## 1. Infrastructure

- [ ] Custom domain configured (DNS pointing to Vercel)
- [ ] SSL/HTTPS active — no mixed content warnings
- [ ] ALL environment variables set in production (`vercel env ls production`)
- [ ] `apps/web/.env.example` is up to date (no secrets, all keys listed with `<FILL_IN>`)
- [ ] No test/dev keys (`sk_test_*`, local URLs) in production env vars

## 2. Database

- [ ] All migrations applied: `supabase db push --project-ref <ref>`
- [ ] RLS enabled on every table with user data
- [ ] RLS tested: user A cannot read or write user B's data
- [ ] Indexes on frequently queried columns (check with `supabase inspect db`)
- [ ] Audit fields on all tables (`created_at`, `updated_at`, soft-delete `deleted_at` where needed)
- [ ] Seed/test data removed or clearly marked as test-only
- [ ] Database backups enabled (Supabase Dashboard -> Database -> Backups)

## 3. Security

- [ ] No secrets in client-side code (check Network tab — no service role keys)
- [ ] CORS configured: `ALLOWED_ORIGINS` set as Supabase secret with prod origins only
- [ ] Webhook signatures verified (Stripe, Resend) — mechanism: `project-standards` skill, `security`
- [ ] Rate limiting on auth endpoints enabled
- [ ] `enable_signup` evaluated per business model in `supabase/config.toml` production block

## 4. Stripe (if applicable)

- [ ] Live keys (`sk_live_*`, `pk_live_*`) in Vercel production env
- [ ] Webhook endpoint registered in Stripe Dashboard (live mode)
- [ ] Events configured: `checkout.session.completed`, `payment_intent.payment_failed`, `customer.subscription.deleted`
- [ ] Test a real purchase in live mode ($1 product -> verify webhook fires -> check DB -> refund)
- [ ] Restricted API keys used (not full secret key)

## 5. Email (if applicable)

- [ ] Custom sending domain verified in Resend (`noreply@yourdomain.com`, not `@example.com`)
- [ ] SPF + DKIM + DMARC DNS records set
- [ ] Test email delivery end-to-end (check inbox AND spam folder)
- [ ] Unsubscribe link present in marketing emails

## 6. Frontend

- [ ] Favicon + apple-touch-icon configured
- [ ] Open Graph meta tags set (title, description, image) on key routes
- [ ] `robots.txt` + `sitemap.xml` present (if public-facing pages)
- [ ] Custom 404 page (`apps/web/app/not-found.tsx`)
- [ ] Error boundaries on critical routes (`apps/web/app/(app)/**/error.tsx`)
- [ ] Loading states on all data-fetching pages (skeletons, not blank)
- [ ] Mobile responsive: tested on real device, not just DevTools
- [ ] Console clean: no errors, no stray `console.log`

## 7. Performance

- [ ] Images use `next/image` with `priority` on first above-the-fold image
- [ ] Bundle size checked: `pnpm build` completes with no oversized chunks
- [ ] Lighthouse > 80 on key marketing and dashboard pages
- [ ] No N+1 queries on list pages (check Supabase Dashboard -> Reports -> Slow Queries)

## 8. Monitoring

- [ ] PostHog configured and events flowing (check PostHog dashboard)
- [ ] Health check endpoint exists (`apps/web/app/api/health/route.ts` returns 200)
- [ ] Uptime monitoring configured (PostHog, BetterStack, or equivalent)
- [ ] Alerts on: error spike, response time > 5s, downtime

## 9. Final smoke test

Run immediately after deploy — see `./smoke-test-post-deploy.md` for the full script.

- [ ] Sign up -> verify email -> login
- [ ] Complete core user journey end-to-end
- [ ] Make a real payment (if applicable) -> verify webhook -> check DB record
- [ ] Test on real mobile device (not DevTools) + incognito browser

## 10. Post-launch (first 24h)

- [ ] Monitor PostHog Error Tracking dashboard
- [ ] Check Stripe webhook logs for delivery failures
- [ ] Watch for rate limit hits (429 responses in Vercel logs)
- [ ] Check `system_logs` table for any server-side errors

## Rules

- Run the full checklist every time — do not skip sections
- Test with real data: live keys, real email, real device
- Test in incognito: catches cached auth and stale state issues
- Monitor for 24h post-launch: most issues surface on day 1
- Fork security items (ALLOWED_ORIGINS, NSAllowsLocalNetworking, vendor placeholders): covered by `./pre-fork-security-checklist.md`
