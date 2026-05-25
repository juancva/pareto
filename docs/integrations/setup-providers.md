---
TITLE: Post-Fork Provider Setup (/setup-providers)
AI_CONTEXT: Load when a fresh fork of the Pareto template needs to be wired to real provider accounts (Supabase remote, Vercel, Resend) before `pnpm dev:start` boots cleanly. Also load when resuming an interrupted setup, re-provisioning a single provider, or debugging why `.pareto/setup-state.json` shows an unexpected status.
DEPENDENCIES:
  - ../../.claude/skills/setup-providers/SKILL.md
  - ../../.claude/skills/setup-supabase/SKILL.md
  - ../../.claude/skills/setup-vercel/SKILL.md
  - ../../.claude/skills/setup-resend/SKILL.md
  - ../decisions/0107-setup-providers-v1-scope.md
  - ../decisions/0105-browser-engine-policy.md
  - ../architecture/monorepo/structure.md
TECH: [supabase, vercel, resend]
---

# Post-Fork Provider Setup

The `/setup-providers` skill orchestrates the manual env-plumbing that a fresh fork would otherwise require before `pnpm dev:start` boots. It wires three providers (Supabase remote, Vercel, Resend), writes only secrets the user authorizes, and resumes cleanly if interrupted.

## When to run

- Just cloned the Pareto template and need to connect real provider accounts.
- Resuming a previously interrupted setup (`/setup-providers --resume`).
- Re-provisioning a single provider after key rotation (`/setup-providers --only=supabase`).

Skip when iterating against local-only Supabase: `pnpm dev:start` already handles that.

## v1 scope

| Provider | Scope | Notes |
|---|---|---|
| Supabase (remote) | Project ref, URL, anon + service role keys, link CLI | Local Supabase keeps working untouched. |
| Vercel | Link project, push env vars, preview URL | Production deploy is out of scope. |
| Resend | API key, verified sending domain, FROM email | DNS via `vercel dns add` if Vercel manages the domain. |

Stripe, PostHog, Expo (EAS), and GitHub repo provisioning are deferred to v2. ADR-0107 records the decision.

## How it runs

1. **Prereqs:** `scripts/prereqs.sh` verifies `supabase`, `vercel`, `jq`, `curl`. Missing tools abort with OS-specific install hints.
2. **Idempotency scan:** `scripts/smoke.sh check_existing_config` detects pre-existing `NEXT_PUBLIC_SUPABASE_URL` (non-local), `.vercel/`, or `RESEND_API_KEY`. Each detection prompts: re-configure / skip (mark `external`) / abort.
3. **State init:** `scripts/state.sh state_init` creates `.pareto/setup-state.json` (gitignored). Metadata only; secrets land in `apps/web/.env.local`.
4. **Sub-skills (sequential):** `/setup-supabase` -> `/setup-vercel` -> `/setup-resend`. Sequential is mandatory: Vercel needs Supabase env vars, Resend needs Vercel for DNS.
5. **Final summary:** 3-row table with status + next action per provider; state file path cited so the user can inspect.

## Flags

| Flag | Effect |
|---|---|
| `--dry-run` | Lists 3 providers (status `pending`), shows steps that WOULD run, writes nothing. |
| `--resume` | Skips providers already at `status: ready`. |
| `--only=supabase\|vercel\|resend` | Single provider; skips the others. |
| `--force` | Overwrites existing config without prompting. Use only when re-provisioning. |

## State file

Location: `.pareto/setup-state.json`. Gitignored (`.pareto/` entry). Schema and full status enum in `.claude/skills/setup-providers/SKILL.md`.

Statuses: `pending`, `ready`, `skipped`, `error`, `external`, `pending_dns` (Resend only).

`scripts/state.sh` refuses any value matching `eyJ[A-Za-z0-9]{10,}` (JWT), `(sk|pk|rk)-[A-Za-z0-9]{10,}` (provider key prefixes), `_key`, `passw`, `.token`, `.secret`. A refused write aborts the orchestrator instead of failing silently.

## Browser engine policy

`agent-browser` (headless) is the default. `claude --chrome` is the fallback only when one of four signals fires: captcha, visible OTP, post-auth UI state, or provider blocks headless. Each fallback cites the signal at the call site. Full policy: `docs/decisions/0105-browser-engine-policy.md` and `.claude/rules/browser-engine-policy.md`.

## Smoke (after full run)

- `.pareto/setup-state.json` shows all 3 providers `ready` (Resend may be `pending_dns` while DNS propagates).
- `apps/web/.env.local` contains: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`.
- `pnpm dev:start` boots without "Missing env var" warnings.
- Sign-up at `http://localhost:3000/sign-up` creates a row in remote `auth.users` and triggers a Resend test email.

Dry-run smoke: `/setup-providers --dry-run` lists 3 providers `pending`, plans steps, touches nothing on disk.

## Known runtime VERIFY flags

Three items survive Phase 5 (sub-skill builders confirm at runtime, not at scaffold time):

- Supabase remote keys CLI command (the exact `supabase projects api-keys` invocation).
- Vercel `env add` interactivity (whether the prompt accepts piped input).
- Resend CLI existence (the orchestrator assumes REST API today).

Each VERIFY flag is documented inline in its sub-skill's Gotchas section.

## Cross-references

- Orchestrator: `.claude/skills/setup-providers/SKILL.md`
- Sub-skills: `.claude/skills/setup-supabase/SKILL.md`, `.claude/skills/setup-vercel/SKILL.md`, `.claude/skills/setup-resend/SKILL.md`
- v1 scope decision: `docs/decisions/0107-setup-providers-v1-scope.md`
- Browser policy: `docs/decisions/0105-browser-engine-policy.md`
- Fork checklist: `docs/fork-guide.md`
- Related setup skill (Resend DNS, pre-existing): `.claude/skills/resend-setup/`
