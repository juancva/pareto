---
name: Dependency Audit Discipline
description: Cadence and pinning for npm/pnpm deps. Tier 1 (auth, crypto, payments, Supabase, Stripe) pins exact, audits weekly. Tier 2 caret pinning, monthly. Every PR runs pnpm audit --prod as a merge gate.
domain: global
tech: [global, nextjs, expo, supabase, stripe]
status: active
---

# Dependency Audit Discipline

## Why this exists

Dependency vulnerabilities are the second-most-common breach vector after credential theft (Verizon DBIR 2024). For a forkable template, an unmaintained dep ships to every fork with the original CVE; for a multi-app monorepo, a shared dep can break web and mobile simultaneously. Without a written cadence, audits drift into "we'll do it before the next release" and never happen.

This standard codifies what to pin, what to audit, and when. The discipline is two-tier (critical vs non-critical) because pinning everything to exact versions creates dependency-update churn that the team will start ignoring; pinning nothing leaves the auth boundary at the mercy of transitive updates.

## Trigger

Apply when:

- Adding or upgrading a dependency in any `package.json`.
- Reviewing a Renovate / dependabot PR.
- Pre-release audit (`/template-readiness`, `/polish-template`).
- Periodic cadence (see Rule).
- A CVE is announced against a dep listed in the repo.

## Rule

### Tier 1: Critical paths (pin exact, audit weekly)

Pin to an exact version (`"1.2.3"`, not `"^1.2.3"` or `"~1.2.3"`) and audit every Monday. Any pkg whose compromise lets an attacker bypass auth, mint tokens, take payment, or read user data is Tier 1.

| Category | Examples |
|----------|----------|
| Auth / session | `@supabase/ssr`, `@supabase/supabase-js`, `next-auth`, `jose`, `iron-session` |
| Crypto | `bcrypt`, `bcryptjs`, `argon2`, `tweetnacl`, `crypto-js` (avoid), any `*-jwt` lib |
| Payments | `stripe`, `@stripe/stripe-js`, `@stripe/react-stripe-js`, `revenuecat-*`, `expo-in-app-purchases` |
| Server framework | `next`, `react`, `react-dom` (lockstep with next), `expo`, `react-native` |
| Database / RLS | `@supabase/postgres-meta` if used, `@supabase/auth-helpers-*` (deprecated, migrate) |
| Email / OTP | `resend`, `nodemailer`, `postmark` |
| File upload | `@supabase/storage-js`, any signed-URL or pre-signed-POST helper |

### Tier 2: Non-critical paths (caret pinning, audit monthly)

Use caret pinning (`"^1.2.3"`) for everything else. UI libs, dev tools, build tools, type definitions. Audit on the first business day of the month.

### Merge gate (every PR)

`pnpm audit --prod --audit-level=high` MUST return clean before a PR merges to `dev` or `main`. Wire into CI as a blocking job (no `continue-on-error: true`). The `--prod` flag excludes devDependencies; the `--audit-level=high` flag excludes low/moderate during this gate (those are caught in the periodic audit, not the per-PR gate, to avoid noise blocking unrelated PRs).

### Major version updates

A major version bump on a Tier 1 dep requires:

1. Read the CHANGELOG (or release notes) for breaking changes.
2. Search for the dep's calls in the codebase and verify each against the new API.
3. Run the full test suite (`pnpm test:all`).
4. Smoke test the affected flow manually (auth flow for `@supabase/ssr`, checkout for `stripe`, etc.).
5. Mention the upgrade in CHANGELOG.md with the breaking change called out.

Major bumps on Tier 2 deps follow normal review; tests must pass.

## Anti-patterns to flag

- A Renovate / dependabot PR merged without running the full test suite, just because CI is green. Tests may not cover the affected code path.
- A Tier 1 dep with caret or tilde pinning. Trivial drift on a Monday morning.
- `pnpm audit` runs only "before release". A bug between releases hits every PR before it surfaces.
- A `pnpm audit` warning silenced with `pnpm audit --audit-level critical` to ship a PR. The fix is to upgrade or pin, not to silence.
- An "internal-only" dep that handles auth but is not in Tier 1. There is no internal-only when a credential is involved.
- A monorepo where `apps/web/package.json` and `apps/mobile/package.json` have different versions of `@supabase/supabase-js`. They MUST lockstep.
- Pinning a transitive dep via `pnpm.overrides` without a comment naming the CVE or upstream issue. Forks inherit the override with no context.

## Verification

```bash
# Tier 1 pinning check (any caret or tilde on a critical dep should fail)
grep -E '"@?(supabase|stripe|bcrypt|argon2|jose|next|react|expo|resend)' apps/*/package.json package.json \
  | grep -E '"\^|~' \
  && { echo "FAIL: Tier 1 dep with caret/tilde pinning"; exit 1; }

# Cross-app version drift check
pnpm list --depth 0 --filter '@pareto/web' | grep '@supabase/supabase-js' > /tmp/web-supabase.txt
pnpm list --depth 0 --filter '@pareto/mobile' | grep '@supabase/supabase-js' > /tmp/mobile-supabase.txt
diff /tmp/web-supabase.txt /tmp/mobile-supabase.txt \
  && echo "OK: web/mobile supabase-js aligned" \
  || { echo "FAIL: web/mobile supabase-js drift"; exit 1; }

# PR merge gate
pnpm audit --prod --audit-level=high
```

## Cadence calendar

| Cadence | Action | Owner |
|---------|--------|-------|
| Every PR | `pnpm audit --prod --audit-level=high` in CI | CI bot |
| Monday weekly | Full `pnpm audit` (no `--audit-level` filter); review moderate+ on Tier 1 paths | Tech lead |
| First business day of month | Tier 2 audit + Renovate batch review | Tech lead |
| Quarterly | Major-version eligibility review (Next, React, Expo, Supabase) | Whole team |
| Any time | Patch within 24h of any CVE >= 7.0 on a listed dep | Whoever is on rotation |

## Cross-references

- Sister standard: `agent-os/standards/global/secret-rotation-lifecycle.md` (deps and secrets rotate on related schedules)
- Sister standard: `agent-os/standards/global/pre-fork-security-checklist.md` (a fork inherits the pinning; audit-after-fork is non-negotiable)
- Sister standard: `agent-os/standards/global/ci-security-scanning.md` (CI baseline that runs the `pnpm audit` merge gate alongside CodeQL + Dependabot)
- CI gate placement: `.github/workflows/*.yml` should include the audit step
- Memory: cross-app version drift is a documented gotcha in monorepo work
