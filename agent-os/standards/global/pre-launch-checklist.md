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

## Infrastructure

- Custom domain configured (DNS pointing to Vercel/hosting)
- SSL/HTTPS active (verify no mixed content)
- ALL environment variables set in production
- `.env.example` is up to date (no secrets, all keys listed)
- No test/dev keys in production env vars

## Database

- All migrations applied: `supabase db push`
- RLS enabled on EVERY table with user data
- RLS tested: user A cannot see user B's data
- Indexes on frequently queried columns
- Audit fields on all tables (`created_at/by`, `updated_at/by`)
- Seed data removed or marked as test
- Database backups enabled

## Security

- No secrets in client-side code (check Network tab)
- CORS configured (no wildcard in production)
- Webhook signatures verified (Stripe, Resend)
- Rate limiting on auth endpoints

## Stripe (if applicable)

- Live keys (`sk_live_*`, `pk_live_*`) in production
- Webhook endpoint registered (live mode)
- Events configured: `checkout.completed`, `payment.failed`, `subscription.deleted`
- Test a real purchase in live mode ($1 product → verify webhook → refund)
- Restricted API keys used (not full secret key)

## Email (if applicable)

- Custom domain verified (`noreply@yourdomain.com`)
- SPF + DKIM + DMARC records set in DNS
- Test email delivery (check inbox AND spam folder)
- Unsubscribe link present

## Frontend

- Favicon + apple-touch-icon set
- Open Graph meta tags (title, description, image)
- `robots.txt` + `sitemap.xml` (if public pages)
- Custom 404 page
- Error boundaries on critical routes (`error.tsx`)
- Loading states on data pages
- Mobile responsive (test on real device)
- Console clean (no errors, no `console.log`)

## Performance

- Images optimized (`next/image`, lazy loading)
- Bundle size checked: `pnpm build`
- Lighthouse > 80 on key pages
- No N+1 queries on list pages

## Monitoring

- Observability layer configured (PostHog required, Sentry recommended for production)
- Health check endpoint (`/api/health`)
- Uptime monitoring configured
- Alerts on: error spike, response time > 5s, downtime

## Final smoke test

- Sign up → verify email → login
- Complete core user journey
- Make a real payment (if applicable) → verify webhook → check DB
- Test on mobile (real device) + incognito

## Post-launch (first 24h)

- Monitor error tracking dashboard
- Check webhook logs for failures
- Watch for rate limit hits (429s)

## Rules

- **Run the full checklist** — don't skip sections
- **Test with real data** — not test keys, not seed data
- **Test on mobile** — real device, not DevTools responsive
- **Test in incognito** — no cached auth, no stale state
- **Monitor 24h post-launch** — most issues surface day 1
- See also: `deployment-basics` for environment promotion
- See also: `env-management` for secrets management
- See also: `security-first` for per-feature security checklist
