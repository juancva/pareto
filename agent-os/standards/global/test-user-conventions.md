---
name: Test User Conventions
description: Canonical forkable convention for test identities. Defines 4 identity types (seed, AI-generated, QA human, ephemeral E2E), email grammar, RFC-reserved @example.com domain (NOT @test.com), canonical env var, and identity resolution order. Seed migrated to @example.com 2026-05-31. Forks cloned before that date use the migration SQL in this standard.
domain: global
tech: [supabase, global]
status: active
related: [testing-strategy, pareto-testing, seed-data-management]
---

# Test User Conventions

Canonical conventions for test identities across seed SQL, fixtures, E2E scripts, and AI agent flows. The single rule that prevents sender-reputation damage and cross-environment collisions.

## Why @example.com and NOT @test.com (CRITICAL, anti-regression)

`test.com` is a real ICANN-registered domain. It has no MX records, but it still causes hard bounces logged by sending providers (Resend, Postmark, SendGrid) and is flagged on spam blocklists. Every fork that seeds with `@test.com` emails and later connects a real Resend domain accumulates bounce events that damage sender reputation.

`@example.com`, `@example.net`, and `@example.org` are permanently reserved by RFC 2606 + RFC 6761 and controlled by IANA. They never resolve, never bounce, and are safe to use in any email-sending flow. Faker.js `internet.exampleEmail()` and Supabase's own docs use them. Do not revert to `@test.com`.

**Current seed state (as of 2026-05-31):** `supabase/seed.sql` uses `@example.com`. Forks cloned before this date still have `@test.com` seeds — use the migration SQL below to update.

## Four identity types

| Type | Email pattern | Receives mail? | SSoT |
|---|---|---|---|
| A. Deterministic seed | `persona@example.com` | No (local only) | `seed.sql` + `tests/fixtures/test-users.ts` |
| B. AI-generated realistic | `{base}+{tag}@{working_domain}` | Yes (Mailpit or real inbox) | `.claude/test-identity.local.yml` (gitignored) |
| C. QA human | real person's email | Yes | local, gitignored, never committed |
| D. Ephemeral E2E | `e2e-${RUN_ID}@example.com` | No | test code only, never seeded |

## Type A: Deterministic seed personas

Canonical set mapped to `supabase/seed.sql`. UUIDs are stable; test assertions can reference them directly.

| Email (target) | Password | UUID | app_role | org_role | Org |
|---|---|---|---|---|---|
| `admin@example.com` | `Password123!` | `...0010` | admin | owner | Northwind |
| `owner@example.com` | `Password123!` | `...0011` | standard | owner | Acme |
| `member@example.com` | `Password123!` | `...0012` | standard | member | Northwind |
| `bulk-NNNNN@example.com` | `Password123!` | random | admin (first 100) / standard | varies | Northwind or Acme |

These personas live in `seed.sql` as `@example.com` (migrated 2026-05-31). Forks cloned before that date: see migration SQL below.

## Grammar rules (all types)

1. **Lowercase only.** Seed SQL MUST use lowercase emails. GoTrue normalizes on the JS client side but NOT at SQL-insertion time; mixed-case seeds cause login failures on direct DB inserts.
2. **`email_confirmed_at = now()`** on every seed row. Without confirmation, local logins fail silently with "Email not confirmed".
3. **Canonical env var:** `TEST_USER_EMAIL` / `TEST_USER_PASSWORD`. Aliases (`SMOKE_TEST_EMAIL`, `QA_ADMIN_EMAIL`, `MAESTRO_TEST_EMAIL`) MUST map to the same values; document in `.env.example` and validate with t3-env.
4. **Password complexity:** `Password123!` satisfies uppercase + lowercase + digit + special, aligning with Supabase's default `password_min_length`. If a fork raises complexity requirements in `config.toml`, update this constant and the seed.
5. **Never commit Type C or Type B addresses.** Those belong in `.claude/test-identity.local.yml` (gitignored).

## Type B grammar (AI-generated realistic)

Format: `{base_local_part}+{tag}@{working_domain}`

- `base_local_part`: who you are, set in `.claude/test-identity.local.yml` (e.g., `jv`)
- `tag` variants:
  - Ephemeral dated: `MMDD-{persona}` (e.g., `0529-provider1`) — safe to delete after the date
  - Long-term stable: `{persona}` (e.g., `provider1`) — persists across sessions
- `working_domain`: the project client's domain, set in `.claude/test-identity.local.yml`

Never hardcode Type B addresses in committed code. Read only from the local config file.

## Local mail capture (Mailpit)

Supabase CLI ships Mailpit at `http://127.0.0.1:54324`. It intercepts ALL outbound mail from local auth with no configuration needed. Use it for confirmation-email flows, magic links, and password reset. API: `GET /api/v1/messages`.

## Identity resolution order (for AI agents)

1. `.claude/test-identity.local.yml` (gitignored, per-project)
2. Mailpit local (port 54324) for flows requiring confirmation emails
3. `apps/web/tests/fixtures/test-users.ts` (typed fixture with seed personas)
4. This standard (grammar reference)
5. Ask the human

## Migration note (existing forks using @test.com)

```sql
-- Run ONCE to migrate seed personas to @example.com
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

After updating `seed.sql`, run `supabase db reset` so fresh local setups pick up the change.

## Rules

- **NEVER use `@test.com`** in seed data, fixtures, or E2E scripts. It is a real domain: bounce risk + sender-reputation damage.
- **Type A emails go in `seed.sql`** and are mirrored as typed constants in `tests/fixtures/test-users.ts`.
- **Type D (`e2e-${RUN_ID}@example.com`)** is generated at test run time; never seeded, never committed.
- **`dev_test_inbox`** in `app_settings` is a deferred seam for staging environments that need real mail routing. Leave the key unset locally; Mailpit handles everything.
