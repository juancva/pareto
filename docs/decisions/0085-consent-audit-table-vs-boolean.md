---
ID: ADR-0085
TITLE: Consent Storage as Append-Only Audit Table (Not Boolean on profiles)
AI_CONTEXT: Load when forking the template and considering simplifying consent storage; when designing any new compliance/consent flow; when bumping ToS or Privacy version; or when re-debating "is the user_consents table overengineering?".
DEPENDENCIES:
  - ./0077-audit-log-placement-server-action-not-rpc.md
  - ./0082-audit-trail-deferred-template-default.md
TECH: [supabase, domain]
---

# 0085. Consent Storage as Append-Only Audit Table (Not Boolean on profiles)

**Date:** 2026-05-09
**Status:** accepted

## Context and Problem Statement

Pareto signup must record that the user accepted the Terms of Service and Privacy Policy. Three storage shapes are commonly used in the wild:

- A single timestamp column on `profiles` (e.g. `terms_accepted_at TIMESTAMPTZ`).
- A JSONB column on `profiles` carrying version, IP, user agent.
- A separate append-only audit table (`user_consents`) keyed by `user_id` + `document_type` + `document_version`, with `ip_address`, `user_agent`, `created_at`.

Pareto already ships the audit table (migration `20260505135208_squashed_baseline.sql`, RPC `record_consent`, RPC `check_user_consent`, helper Server Action wired to `onAuthStateChange("SIGNED_IN")` in `apps/web/components/auth/sign-up-form.tsx`). The 2026-05-09 review surfaced a fair question: for a forkable boilerplate, is this overengineering versus a single boolean or date column on `profiles`?

The decision matters for forks. Migrating from boolean to audit table later is destructive (the historical proof that GDPR Article 7 requires no longer exists). Migrating from audit table to boolean is trivial. The default sets the ceiling, not the floor.

## Considered Options

- **Option A: `profiles.terms_accepted_at TIMESTAMPTZ` + `profiles.terms_version TEXT` (and same for privacy).** Pros: single-table read, trivial mental model, 4 columns total. Cons: no historical record across version bumps (overwriting `terms_version` from `1.0` to `2.0` destroys proof of original consent); does not satisfy GDPR Article 7 ("the controller shall be able to demonstrate that the data subject has consented to processing of his or her personal data") because demonstrating means producing the original artifact; bloats `profiles` (a hot table read on every authenticated request) with legal-historical data that does not change after creation; loses IP and user-agent unless 4 more columns are added, at which point the table is doing two jobs.

- **Option B: `profiles.consent JSONB` carrying `{ terms: { v, at, ip, ua }, privacy: { ... } }`.** Pros: one column. Cons: JSONB is mutable by definition (UPDATE replaces it); cannot enforce append-only semantics; loses Postgres index simplicity (querying "users who accepted v1.0" requires a GIN index plus JSONB path expressions instead of a plain B-tree on `(document_type, document_version)`); harder to audit because schema lives in application code, not in migrations; combines the worst of A (still on hot table) with the worst of C (extra parsing).

- **Option C: Separate `user_consents` audit table, append-only, no UPDATE/DELETE RLS policies, columns `(user_id, document_type, document_version, ip_address INET, user_agent TEXT, created_at)`.** Pros: satisfies GDPR Article 7 by construction (proof is the row); supports re-acceptance on version bump (insert another row, prior row stays); unblocks SOC 2 Type II / HIPAA / ISO 27001 audits, all of which require immutable consent logs; keeps `profiles` clean; aligns with how Stripe, Linear, Vercel, Auth0, Clerk, WorkOS, Stytch, OneTrust, and Cookiebot store consent (the entire consent-management product category, e.g. OneTrust, is built on this pattern). Cons: 2 extra rows per signup (storage cost ~negligible at any realistic scale: 2M rows for 1M signups ~200MB); a JOIN if the UI wants to display "you accepted on date X" (not on hot path, paid only when the account page renders); ~3-5 minutes of extra explanation for a developer new to the codebase; signup latency adds ~50ms post-redirect (already mitigated: `Promise.allSettled` runs after `SIGNED_IN`, off the critical path).

## Decision Outcome

**Chosen: Option C.** The audit table stays as the template default. Four reasons:

1. **Asymmetric reversibility.** Forks that decide they do not need history can drop the table and replace with a boolean in one migration. Forks that ship a boolean and later need history cannot reconstruct what does not exist. When a decision is asymmetric, default to the option with the cheaper escape route.

2. **GDPR / CCPA / LGPD baseline.** A single user located in the EU, Brazil, or California subjects the app to regulatory regimes that explicitly require demonstrable, versioned consent. Detection happens by IP, not by company headquarters. The boolean does not satisfy these regimes; the audit table does. Pareto markets itself at "Staff-grade Pareto" with security as a top pillar; shipping a default that fails common compliance baselines contradicts the value proposition.

3. **Industry convergence.** The audit-table pattern is not one valid option among many; it is what serious B2B / SaaS companies and the entire consent-management product category use. The boolean appears in tutorials and hackathon code, not in production at companies that have been audited.

4. **The cost is already paid and ongoing cost is near zero.** The migration, RPCs, RLS, server action, and frontend integration already exist and are tested. Removing them does not save engineering hours today; it removes a capability that has compounding value over the life of the fork.

## Consequences

**Positive:**
- Forks that grow into compliance-sensitive territory (EU users, payment processing, B2B selling to enterprise) inherit a consent system that already passes audit; no rebuild needed.
- The pattern is reusable: any future "user accepted X version on date Y" requirement (cookie banners, marketing opt-in versioning, AI training opt-out) can land in the same `user_consents` table with a new `document_type` enum value.
- `profiles` stays focused on user-mutable data, improving cache locality and reducing churn on a hot table.

**Negative:**
- A fork that knows it will never expand beyond a hobbyist deployment carries unused infrastructure. Documented mitigation: drop the table and replace `recordConsent()` calls with a boolean column update; estimated effort 30 minutes including migration.
- New developers must learn that consent is not on `profiles`. Documented mitigation: this ADR plus the `record_consent` RPC name make the discovery path obvious.
- Right-to-erasure (GDPR Article 17) requests must explicitly handle `user_consents` (delete user's rows or mark with a tombstone). Documented as a known fork-time obligation in `docs/product/app-snapshot.md` if it becomes relevant.

## Notes

The companion change in this commit activated the feature flag (`NEXT_PUBLIC_TERMS_VERSION=1.0`, `NEXT_PUBLIC_PRIVACY_VERSION=1.0`) in `apps/web/.env.example`. Forks that disable the checkbox should comment those lines back out; the table stays as ready-to-use seed.

The re-acceptance gate (when ToS version bumps, force users to re-accept before continuing) is intentionally out of scope for this ADR and tracked in `docs/product/roadmap-ideas.md`. The `check_user_consent` RPC exists; the gating route does not.

## Related

- ADR-0077: Audit logs live in TS server actions, not in SECURITY DEFINER RPCs. `record_consent` is the rare RPC-side write because the IP and user-agent must be captured server-side; the gating call still flows through a server action.
- ADR-0082: General audit-trail coverage deferred. Consent is the exception because legal regimes specifically require it; deferring it has direct compliance cost, while deferring general mutation auditing is a fork-time choice.
