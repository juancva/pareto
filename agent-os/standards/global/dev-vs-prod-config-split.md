---
name: Dev vs Prod Config Split
description: Config files (toml, yaml, json, env) where defaults differ between dev and prod MUST be split (config.toml + config.local.toml) OR driven by env(...) interpolation. Single-file dev defaults that ship to prod are silent security regressions.
domain: global
tech: [global, supabase, vercel, github-actions]
status: active
---

# Dev vs Prod Config Split

## Why this exists

A single `config.toml` (or `config.yaml`, or `.env`) with developer-friendly defaults that ALSO ships as the prod source-of-truth is the canonical silent regression pattern. The developer flips `enable_confirmations = false` to skip email verification while testing locally, commits the file, forgets to flip it back, deploys to staging or prod. From that moment until someone notices, every signup creates an unverified account.

The pattern repeats:

- Supabase `config.toml` with `enable_confirmations`, `secure_password_change`, `double_confirm_changes` set to `false` for local dev.
- `next.config.ts` with `unoptimized: true` left from a debugging session.
- GitHub Actions workflow with `if: false` to skip a job, forgotten.
- Vercel project settings with a dev-only env override that survives a `vercel env pull`.

The fix pattern: either split (canonical-prod-defaults file + dev-override file in `.gitignore`) OR use `env(...)` interpolation so the same file branches by environment. Either way, the default that ships in git is the PROD-SAFE one, and dev convenience is opt-in.

## Trigger

Flag when reviewing or writing a config file where:

- A value changes behavior between dev and prod (auth, security, observability, billing, feature flags).
- The dev-friendly default is committed (the prod operator would have to know to change it).
- No split exists (no `*.local.toml`, no `env(...)` interpolation).
- A comment says "remember to flip this in prod" or "production uses true" without a mechanism to enforce it.

Concrete examples to flag:

- `supabase/config.toml` `[auth.email]` toggles set to `false`.
- `next.config.ts` with `unoptimized: true`, `eslint.ignoreDuringBuilds: true`, `typescript.ignoreBuildErrors: true`.
- `eas.json` with `gradleCommand: "assembleDebug"` in a profile that doubles as preview.
- CI workflow with `if: github.event_name == 'pull_request'` guard removed during testing.

Skip when:

- The config is documented as dev-only (lives in `*.local.*`, `dev.*`, or `.gitignore`'d).
- The value is identical in dev and prod (no split needed).
- The runtime is hardcoded to dev (e.g., a script that only runs locally).

## Rule

Adopt ONE of two patterns:

### Pattern A: Split files

```toml
# supabase/config.toml (committed, prod-safe defaults)
[auth.email]
enable_confirmations = true
secure_password_change = true
double_confirm_changes = true

# supabase/config.local.toml (gitignored, dev overrides)
[auth.email]
enable_confirmations = false
```

The Supabase CLI loads `config.local.toml` on top of `config.toml` when present. Dev gets the override; prod sees only the committed file.

### Pattern B: env(...) interpolation

```toml
# supabase/config.toml (committed, value branches by environment)
[auth.email]
enable_confirmations = env(SUPABASE_AUTH_REQUIRE_EMAIL_CONFIRM, "true")
secure_password_change = env(SUPABASE_AUTH_SECURE_PASSWORD_CHANGE, "true")
```

```bash
# .env.local (dev, gitignored)
SUPABASE_AUTH_REQUIRE_EMAIL_CONFIRM=false

# .env.production (prod operator overrides if needed; default is safe)
# (unset = uses the "true" default)
```

The default literal in the config is the prod-safe value. Dev opts in via `.env.local`.

**Critical fork rule:** `.env.example` ships prod-safe defaults; NEVER copy `.env.local` values into it. A forking developer who copies `.env.local` -> `.env.example` (or vice versa) re-introduces the regression this standard exists to prevent. Cross-ref: `agent-os/standards/global/env-management.md` for full env file hygiene.

## Anti-patterns to flag

- `config.toml` with `enable_confirmations = false` and a comment "production uses true". The comment is not a mechanism; ship dev-safe defaults.
- `.env.example` containing dev-friendly values without a fork-checklist line saying "change for prod".
- Split files with prod-unsafe defaults in the committed file. Defeats the purpose.
- env(...) interpolation with a fallback that is the dev-safe value. Same defeat.
- "We have a CI gate to catch this" without showing the gate. Verify the gate exists or treat as missing.

## Cross-references

- Sister standard: `agent-os/standards/global/vendor-placeholder-strings.md` (vendor placeholders in config files compose with this rule).
- Skill: `polish-template` Tier 2 includes a dev-defaults check at audit time.
- Supabase reference: `supabase/config.toml` supports `env(VAR, "default")` interpolation.

## Verification

For Supabase specifically:

```bash
# Find toggles that change behavior
grep -nE "enable_confirmations|secure_password_change|double_confirm_changes|enable_signup|allow_anonymous" supabase/config.toml

# For each toggle:
# - If literal `true`: prod-safe, OK
# - If literal `false`: flag unless config.local.toml exists with the override
# - If env(...): OK if the default is prod-safe
```

For Next.js:

```bash
grep -nE "unoptimized|ignoreDuringBuilds|ignoreBuildErrors|reactStrictMode.*false" next.config.ts
# Each hit: confirm it's gated by NODE_ENV or env var.
```

For CI:

```bash
grep -nE "if:.*false|if:.*always\\(\\)" .github/workflows/*.yml
# Each hit: confirm it's an intentional permanent guard, not a forgotten test flag.
```
