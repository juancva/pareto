---
name: Pre-Fork Security Checklist
description: Mandatory items every fork of a forkable template MUST verify before its first non-local deploy. Each item is a documented failure mode discovered in past forks. Skipping any item ships a known security or DX trap.
domain: global
tech: [global, supabase, nextjs, expo, vercel, resend]
status: active
---

# Pre-Fork Security Checklist

## Why this exists

Every fork of a forkable template inherits the template defaults. The defaults are tuned for local dev, not prod. Without a checklist that fires at the moment of the first non-local deploy, each fork rediscovers the same traps: a missing `ALLOWED_ORIGINS` 500s the first Edge Function call, an `NSAllowsLocalNetworking: true` flag leaks to App Store review, a `noreply@example.com` Resend sender rejects every transactional email. The cost is measured per fork, multiplied by the number of forks.

The checklist below is the codified list of items that BURNED a past fork or audit. Each row is a discovered failure mode, not a hypothesis. The verification commands are grep-able so a CI gate (or a fork-init script) can enforce the checklist.

## Trigger

Run this checklist when:

- A fork prepares its first deploy to a non-local Supabase project, Vercel preview, or EAS preview build.
- A template release is tagged (the template author verifies before publishing).
- After a major template upgrade pull (release notes mention "security" or "config").
- During a fork-readiness audit (`/template-readiness` Tier 1).

Skip per-item only with an authorization comment in the file naming the reason and an approver.

## Mandatory items

Each row is mandatory unless explicitly authorized in a code comment with the format `// pre-fork-skip: {item} — {reason} — authorized by {name} on {YYYY-MM-DD}`.

| # | Item | File / Surface | Verification command | Failure mode if skipped |
|---|------|----------------|---------------------|--------------------------|
| 1 | `ALLOWED_ORIGINS` set as Supabase secret with prod origins | Supabase Dashboard secrets + `supabase/functions/_shared/cors.ts` | `supabase secrets list --project-ref <ref>` shows `ALLOWED_ORIGINS` | All Edge Functions return 500 on first call (cors module throws at module load when `ENV=production`) |
| 2 | `NSAllowsLocalNetworking` removed from prod build of `apps/mobile/app.json` | `apps/mobile/app.json` `expo.ios.infoPlist.NSAppTransportSecurity` | `grep -n NSAllowsLocalNetworking apps/mobile/app.json` returns 0 hits OR commented as dev-only | App Store rejection during review; permits arbitrary HTTP to local addresses in prod |
| 3 | `RESEND_FROM_EMAIL` set to a Resend-verified domain (not `noreply@example.com`) | Edge Function env + `apps/web/.env.local` (or production env) | `grep -n example.com supabase/functions/_shared/email.ts apps/web/lib/email/index.ts` returns hits only as fallback defaults | Resend rejects every transactional email (verified-domain check fails) |
| 4 | `OPENROUTER_API_KEY` set if `/api/ai/chat` is exposed, OR the route is disabled | `apps/web/lib/env.ts` + Vercel env vars | `vercel env ls production` shows `OPENROUTER_API_KEY` OR `apps/web/app/api/ai/chat/route.ts` returns 404 | AI chat endpoint returns 500 on every call with no breadcrumb |
| 5 | `enable_signup` evaluated and set per business model | `supabase/config.toml` `[auth] enable_signup` and `[remotes.production.auth]` override | `grep -n 'enable_signup' supabase/config.toml` shows the value + a comment naming the business choice | Open signup ships by default; invite-only apps leak access; closed-beta gets spam signups |
| 6 | Vendor placeholders replaced (Expo owner, bundle ID, site URL, package.json metadata) | `apps/mobile/app.json`, `apps/web/.env.example`, `package.json` | `grep -rn "<template-owner>\|com.<template>\|example.com\|your-app" apps/ package.json` returns 0 hits | EAS build fails (owner rejected), Apple bundle ID collision, broken open-redirect URLs |
| 7 | `.env.local` (dev) NOT copied verbatim into `.env.production` (or remote env) | `apps/web/.env.local`, `apps/web/.env.production`, Vercel env | `diff` shows dev-friendly toggles (`SUPABASE_AUTH_REQUIRE_EMAIL_CONFIRM=false`, etc.) absent from prod env | Dev toggles for email confirm / secure password change ship to prod, weakening auth |
| 8 | `[remotes.production.auth.sessions]`, `auth.rate_limit`, `auth.captcha` overrides reviewed | `supabase/config.toml` production block | `grep -n 'remotes.production.auth' supabase/config.toml` shows uncommented blocks with prod-appropriate values | Inherits dev rate limits (`email_sent = 2` locks real users out) and 24h session timebox |
| 9 | Supabase Dashboard JWT expiry, SMTP, OAuth providers configured (not local defaults) | Supabase Dashboard | Manual check: Auth -> Email Templates customized; Auth -> Providers enabled; Project Settings -> JWT signing keys rotated | Default 1h JWT + default email templates + zero OAuth = broken UX day 1 |
| 10 | Storage buckets evaluated: `avatars` `public=true` either justified in code OR flipped private with signed URLs | `supabase/config.toml` `[storage.buckets]` + ADR for each public bucket | `grep -A2 '\[storage.buckets' supabase/config.toml` shows `public` flag with an inline comment | Public bucket leaks PII (filenames) via path enumeration; CDN cache pollution |

Items 1-8 are blocking (verification command runs in CI / fork-init). Items 9-10 are manual (require human judgment per fork's business model).

## Anti-patterns to flag

- A README or fork checklist that lists items WITHOUT the verification commands. The command is the gate; the prose is documentation.
- Authorization comments that skip an item without naming an approver or a reason. `// pre-fork-skip: 2` alone is not authorization.
- A "TODO before prod" comment in code. Defer to the checklist or remove the code path. A TODO is not a mechanism.
- Per-fork variation that quietly drops items because "we don't need that". If the item does not apply (e.g., no mobile app), comment the row out with the reason. Silent omission is drift.
- Skipping the verification step because "we already ran it last week". The state of secrets and env vars changes; verify every deploy.

## Verification (run before tagging a deploy)

```bash
# Item 1: ALLOWED_ORIGINS set
supabase secrets list --project-ref "$SUPABASE_PROJECT_REF" | grep -q '^ALLOWED_ORIGINS$' \
  || { echo "FAIL: ALLOWED_ORIGINS not set"; exit 1; }

# Item 2: NSAllowsLocalNetworking absent or commented
grep -nE '"NSAllowsLocalNetworking"\s*:\s*true' apps/mobile/app.json \
  && { echo "FAIL: NSAllowsLocalNetworking is on"; exit 1; }

# Item 3: No example.com fallback in production env
grep -n 'RESEND_FROM_EMAIL=' apps/web/.env.production 2>/dev/null \
  | grep -q example.com && { echo "FAIL: example.com sender"; exit 1; }

# Item 5: enable_signup commented or explicitly set
grep -nE '^\s*enable_signup\s*=' supabase/config.toml \
  || { echo "FAIL: enable_signup not declared"; exit 1; }

# Item 6: Vendor placeholders absent
grep -rn 'pareto-owner\|com\.pareto\.\|example\.com\|your-app\|your-company' \
  apps/mobile/app.json apps/web/.env.example package.json 2>/dev/null \
  && { echo "FAIL: placeholders remain"; exit 1; }

# Item 8: production overrides exist
grep -nE '\[remotes\.production\.auth\.(sessions|rate_limit|captcha)\]' supabase/config.toml \
  | wc -l | grep -qE '^\s*[3-9]\s*$' \
  || { echo "FAIL: production auth overrides missing"; exit 1; }
```

Wire into a `scripts/pre-deploy-check.sh` that the fork runs before every prod deploy. CI gate is the canonical enforcement layer; running locally is the secondary checkpoint.

## Cross-references

- Sister standard: `agent-os/standards/global/dev-vs-prod-config-split.md` (the mechanism for items 5, 7, 8)
- Sister standard: `agent-os/standards/global/vendor-placeholder-strings.md` (the mechanism for item 6)
- Sister standard: `agent-os/standards/supabase/post-squash-hardening.md` (DB primitives that ship via squash baseline)
- Sister standard: `agent-os/standards/global/ci-security-scanning.md` (the CI workflow that enforces several checklist items pre-merge)
- Skill: `/template-readiness` Tier 1 audits items 1-6 automatically
- Skill: `/polish-template` includes a pre-fork checklist sweep
- ADR: `docs/decisions/0091-fork-time-index-yml-filtering.md` (fork hygiene at template level)
