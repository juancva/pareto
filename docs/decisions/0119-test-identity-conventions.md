---
ID: ADR-0119
TITLE: Test identity convention — @example.com seeds + parametrized plus-addressing grammar
AI_CONTEXT: Load when working with seed data, test users, E2E fixtures, env vars for test credentials, or any file that creates/references test email addresses. This ADR prevents reversion to @test.com (a real domain that causes hard bounces) and establishes the canonical env var names and password convention across all test surfaces.
DEPENDENCIES:
  - agent-os/standards/global/test-user-conventions.md
---

# 0119. Test identity convention — @example.com seeds + parametrized plus-addressing grammar

**Status:** accepted
**Date:** 2026-05-31

## Context

Since inception, `supabase/seed.sql` used `@test.com` addresses for seed users. In May 2026,
research revealed that `test.com` is a real ICANN-registered domain. It has no MX records, but
every transactional email sent to `*@test.com` produces a hard bounce event logged by sending
providers (Resend, Postmark, SendGrid). Hard bounces accumulate in the sender's reputation score,
and once a domain crosses provider-defined thresholds, deliverability to real inboxes degrades.
Every fork of this template that connects a real Resend domain inherits this bounce risk silently.

A secondary problem: four different env var prefixes (`SMOKE_TEST_*`, `QA_ADMIN_*`,
`TEST_USER_*`, `MAESTRO_TEST_*`) and inconsistent passwords (`testpass123`, `password123`,
`Password123!`) coexisted across seed SQL, E2E scripts, and Maestro configs. An AI or human
setting up a test environment had to cross-reference multiple files to assemble valid credentials.

A third problem: there was no documented place to store "AI-generated realistic" test identities
(Type B: email addresses under a real working domain used for flows that require real mail
delivery, such as magic links and OAuth callbacks). These addresses were either hardcoded in
committed code or held only in the developer's head.

## Decision

1. **Seed users use `@example.com`.** RFC 2606 and RFC 6761 permanently reserve `example.com`,
   `example.net`, and `example.org` for documentation and testing; they are IANA-controlled,
   never resolve, and never produce bounces. Faker.js `internet.exampleEmail()` and Supabase's
   own docs use this convention. Revert to `@test.com` is explicitly prohibited (see standard).

2. **Canonical password for all seed users: `Ab12345678.`.** This value satisfies uppercase +
   lowercase + digit + special character, surviving Supabase's default `password_min_length`
   rules and most fork-level complexity requirements. It replaces inconsistent variants.

3. **Canonical env var: `TEST_USER_EMAIL` / `TEST_USER_PASSWORD`.** The other names
   (`SMOKE_TEST_EMAIL`, `QA_ADMIN_EMAIL`, `MAESTRO_TEST_EMAIL`) become documented aliases that
   MUST map to the same values. t3-env validation enforces the canonical names. `.env.example`
   documents the aliases with arrows: `SMOKE_TEST_EMAIL=TEST_USER_EMAIL`.

4. **Type B accounts (AI-generated, receive real mail) use plus-addressing:
   `{base_local_part}+{tag}@{working_domain}`.** The base local part and working domain come from
   `.claude/test-identity.local.yml` (gitignored, per-project). A committed stub at
   `.claude/test-identity.local.yml.example` documents the format. Type B addresses are NEVER
   hardcoded in committed code.

5. **Real-mail capture in local dev: Mailpit (port 54324).** The Supabase CLI ships Mailpit as
   part of `supabase start`; it intercepts all outbound auth mail with zero configuration.
   No additional install is required for magic-link or password-reset test flows.

6. **Machine-readable seed registry: `apps/web/tests/fixtures/test-users.ts`.** A typed
   TypeScript file exports each persona with its email, UUID, roles, and `relatedTables`. Test
   assertions import constants from here instead of hardcoding strings.

7. **AI proactive resolution rule: `~/.claude/rules/test-identity-resolution.md`.** Defines a
   4-source lookup chain (local yml, Mailpit, fixtures file, this standard) so AI agents can
   resolve test identities without interrupting the developer.

The full behavioral spec (four identity types, grammar rules, migration SQL, rules) lives in
`agent-os/standards/global/test-user-conventions.md`.

## Consequences

**Positive:**
- No hard bounces from seed data. Forks that connect a real Resend domain no longer accumulate
  bounce events from leftover `@test.com` seed rows.
- Consistent credentials across all test surfaces: seed SQL, E2E scripts, Maestro, fixtures.
- AI agents resolve test identities through the lookup chain without stopping to ask.
- Single canonical env var simplifies CI setup and reduces `cp .env.example .env` errors.

**Negative:**
- Forks with existing `@test.com` seeds must run a one-time migration:
  ```sql
  UPDATE auth.users SET email = replace(email, '@test.com', '@example.com')
    WHERE email LIKE '%@test.com';
  UPDATE auth.identities
    SET identity_data = identity_data || jsonb_build_object(
      'email', replace(identity_data->>'email', '@test.com', '@example.com')
    )
    WHERE identity_data->>'email' LIKE '%@test.com';
  UPDATE profiles SET email = replace(email, '@test.com', '@example.com')
    WHERE email LIKE '%@test.com';
  ```
  Then `supabase db reset` to re-seed from the updated `seed.sql`. This is a one-time cost.

**Neutral:**
- `@test.com` addresses in pure mock/unit tests (no real Supabase, `vi.fn()` stubs) are
  left as-is. They never pass through email infrastructure, so they produce no bounces. Changing
  them would be cosmetic churn with no safety benefit.

## Alternatives rejected

**`.test` TLD (`user@pareto.test`):** RFC 6761 reserves `.test` for local use and it is
technically valid. Rejected because Faker.js does not default to it, it looks unfamiliar to
newcomers, and `@example.com` is already the industry standard in Supabase documentation.

**`@invalid` TLD:** RFC 2606 reserves `.invalid`. Rejected: too hostile-looking and confusing
for developers new to the codebase.

**Keep `@test.com`:** Real domain. Causes hard bounces. Flagged on spam blocklists. Silently
damages sender reputation of every fork that connects a production email provider.

## Amendments

- **2026-06-09:** Canonical password changed from `Password123!` to `Ab12345678.` across seed
  SQL, fixtures, QA scripts, E2E ephemeral users, and all test surfaces. Rationale and grammar
  constraints (uppercase + lowercase + digit + special) are unchanged; only the literal value
  was rotated. Decision #2 and the standard table now reflect `Ab12345678.`.
