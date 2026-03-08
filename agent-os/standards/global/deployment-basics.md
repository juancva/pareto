# Deployment Basics: Ship with Confidence

Deploy often, deploy safely, rollback fast.

## Vercel Auto-Deploy Config

```
git push → Vercel auto-deploys:
  - PR push → Preview deployment (unique URL)
  - Merge to dev → Staging deployment
  - Merge to main → Production deployment
```

- Preview deployments are automatic per PR -- use them for visual review
- Protect `main` branch -- require PR approval before merge

## Supabase Environments

| Environment | DB | Edge Functions |
|-------------|----|----|
| Local | `supabase start` (local Docker) | `supabase functions serve` |
| Staging | Separate Supabase project or branch | Deployed to staging project |
| Production | Production Supabase project | Deployed to production project |

## Rollback Strategy

```bash
# Vercel: instant rollback to previous deployment
# Dashboard → Deployments → Click "..." → Promote to Production
vercel rollback

# Supabase DB: migrations are harder to rollback
# Always write DOWN migrations for destructive changes
# See migration-safety standard for risk classification
```

## Pre-Deploy Checklist

- [ ] All tests pass (`pnpm test`)
- [ ] TypeScript compiles (`npx tsc --noEmit`)
- [ ] Lint passes (`pnpm run lint`)
- [ ] Preview deployment reviewed visually
- [ ] Environment variables set in production (see `env-management`)
- [ ] Database migrations tested on staging first

## Rules

- **Never deploy directly to production** -- always through PR -> staging -> production
- **Preview deployments** for every PR -- visual review before merge
- **Rollback plan** before deploying risky changes -- know how to undo
- **Database migrations first** -- deploy DB changes before app changes (backward compatible)
- **Feature flags** for big features -- deploy code hidden, enable gradually (see `feature-flag-lifecycle`)
- **Monitor after deploy** -- check error rates and performance for 15 minutes post-deploy
