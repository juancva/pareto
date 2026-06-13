---
TITLE: Pre-Fork Security Checklist
AI_CONTEXT: Load when preparing a fork of this template for first non-local deploy, after a major template upgrade, or during a fork-readiness audit.
DEPENDENCIES:
  - ./secret-rotation-log.md
TECH: [global, supabase, nextjs, expo, vercel, resend]
---

# Pre-Fork Security Checklist

Mandatory items every fork MUST verify before its first non-local deploy. Each item is a documented failure mode discovered in past forks. Skipping any item ships a known security or DX trap.

## When to run

- Fork prepares its first deploy to a non-local Supabase project, Vercel preview, or EAS preview build.
- A template release is tagged (template author verifies before publishing).
- After a major template upgrade (release notes mention "security" or "config").
- During a fork-readiness audit.

Skip individual items only with an authorization comment:
```
// pre-fork-skip: {item-number} — {reason} — authorized by {name} on {YYYY-MM-DD}
```

## Mandatory items

| # | Item | File / Surface | Verification command | Failure mode if skipped |
|---|------|----------------|---------------------|--------------------------|
| 1 | `ALLOWED_ORIGINS` set as Supabase secret with prod origins | Supabase Dashboard secrets + `supabase/functions/_shared/cors.ts` | `supabase secrets list --project-ref <ref>` shows `ALLOWED_ORIGINS` | All Edge Functions return 500 on first call |
| 2 | `NSAllowsLocalNetworking` removed from prod build of `apps/mobile/app.json` | `apps/mobile/app.json` `expo.ios.infoPlist.NSAppTransportSecurity` | `grep -n NSAllowsLocalNetworking apps/mobile/app.json` returns 0 hits | App Store rejection; permits HTTP to local addresses in prod |
| 3 | `RESEND_FROM_EMAIL` set to a Resend-verified domain (not `noreply@example.com`) | Edge Function env + `apps/web/.env.local` (or production env) | `grep -n example.com supabase/functions/_shared/email.ts apps/web/lib/email/index.ts` returns only fallback defaults | Resend rejects every transactional email |
| 4 | `OPENROUTER_API_KEY` set if `/api/ai/chat` is exposed, OR the route is disabled | `apps/web/lib/env.ts` + Vercel env vars | `vercel env ls production` shows `OPENROUTER_API_KEY` OR route returns 404 | AI chat endpoint returns 500 on every call with no breadcrumb |
| 5 | `enable_signup` evaluated and set per business model | `supabase/config.toml` `[auth] enable_signup` and `[remotes.production.auth]` override | `grep -n 'enable_signup' supabase/config.toml` shows value + comment naming the business choice | Open signup ships by default; invite-only apps leak access |
| 6 | Vendor placeholders replaced (Expo owner, bundle ID, site URL, package.json metadata) | `apps/mobile/app.json`, `apps/web/.env.example`, `package.json` | `grep -rn "<template-owner>\|com.<template>\|example.com\|your-app" apps/ package.json` returns 0 hits | EAS build fails; Apple bundle ID collision; broken redirect URLs |
| 7 | `.env.local` (dev) NOT copied verbatim into production env | `apps/web/.env.local` vs Vercel production env | `diff` confirms dev-only toggles (`SUPABASE_AUTH_REQUIRE_EMAIL_CONFIRM=false`, etc.) absent from prod | Dev auth toggles ship to prod, weakening auth |
| 8 | `[remotes.production.auth.sessions]`, `auth.rate_limit`, `auth.captcha` overrides reviewed | `supabase/config.toml` production block | `grep -n 'remotes.production.auth' supabase/config.toml` shows uncommented blocks with prod values | Inherits dev rate limits and 24h session timebox |
| 9 | Supabase Dashboard JWT expiry, SMTP, OAuth providers configured (not local defaults) | Supabase Dashboard | Manual check: Auth -> Email Templates; Auth -> Providers; Project Settings -> JWT signing keys rotated | Default 1h JWT + default email templates + no OAuth = broken UX day 1 |
| 10 | Storage buckets evaluated: `avatars` `public=true` either justified in code OR flipped private with signed URLs | `supabase/config.toml` `[storage.buckets]` + ADR for each public bucket | `grep -A2 '\[storage.buckets' supabase/config.toml` shows `public` flag with inline comment | Public bucket leaks PII via path enumeration |

Items 1-8 are blocking (can be scripted). Items 9-10 are manual (require human judgment per fork's business model).

## Verification script

Wire into `scripts/pre-deploy-check.sh`. Run before every prod deploy.

```bash
#!/usr/bin/env bash
set -e

# Item 1: ALLOWED_ORIGINS set
supabase secrets list --project-ref "$SUPABASE_PROJECT_REF" | grep -q '^ALLOWED_ORIGINS$' \
  || { echo "FAIL: ALLOWED_ORIGINS not set"; exit 1; }

# Item 2: NSAllowsLocalNetworking absent
grep -nE '"NSAllowsLocalNetworking"\s*:\s*true' apps/mobile/app.json \
  && { echo "FAIL: NSAllowsLocalNetworking is on"; exit 1; } || true

# Item 3: No example.com sender in production env
grep -n 'RESEND_FROM_EMAIL=' apps/web/.env.production 2>/dev/null \
  | grep -q example.com && { echo "FAIL: example.com sender in prod"; exit 1; } || true

# Item 5: enable_signup explicitly declared
grep -nE '^\s*enable_signup\s*=' supabase/config.toml \
  || { echo "FAIL: enable_signup not declared"; exit 1; }

# Item 6: Vendor placeholders absent
grep -rn 'pareto-owner\|com\.pareto\.\|example\.com\|your-app\|your-company' \
  apps/mobile/app.json apps/web/.env.example package.json 2>/dev/null \
  && { echo "FAIL: vendor placeholders remain"; exit 1; } || true

# Item 8: Production auth overrides exist
grep -nE '\[remotes\.production\.auth\.(sessions|rate_limit|captcha)\]' supabase/config.toml \
  | wc -l | grep -qE '^\s*[3-9]\s*$' \
  || { echo "FAIL: production auth overrides missing"; exit 1; }

echo "✅ Pre-fork security checks passed"
```

## Anti-patterns

- A checklist that lists items WITHOUT verification commands. The command is the gate; prose is documentation.
- Authorization comments that skip an item without naming an approver or reason.
- A "TODO before prod" comment in code. Defer to this checklist or remove the code path.
- Silently omitting items that "don't apply" — comment the row out with the reason instead.
- Skipping the verify step because "we ran it last week". Secrets and env vars change; verify every deploy.

## Cross-references

- Secret rotation schedule: `./secret-rotation-log.md`
- ADR-0091: fork-time `index.yml` filtering
- Skill: `project-standards` (security section covers CORS, RLS, auth hardening mechanisms)
