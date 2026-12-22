# Gotchas: /setup-providers

Non-obvious traps the orchestrator (and its sub-skills) MUST avoid.

### G1: State file as secret leak

**Symptom:** developer commits `.pareto/setup-state.json` and the file contains a Supabase service role key, a Resend API key, or a JWT.
**Why it happens:** convenient temptation to "just put it in state so resume works without asking again."
**Correct pattern:** secrets go to `apps/web/.env.local` (gitignored). State file is metadata only: project refs, URLs, timestamps, statuses. `scripts/state.sh state_write` refuses values matching `eyJ[A-Za-z0-9]{10,}`, `(sk|pk|rk)-[A-Za-z0-9]{10,}`, or `_key|passw|\.token|\.secret`. If a refusal triggers, orchestrator surfaces the refusal and aborts.
**First seen:** 2026-05-24 (build-time, per plan review).

### G2: Sub-skills not yet implemented

**Symptom:** `/setup-providers` crashes with "skill not found" when invoked before Phases 2-4 of `ya-enchanted-bird.md` are built.
**Why it happens:** the orchestrator is Phase 1; sub-skills land later.
**Correct pattern:** before dispatching `/setup-{provider}`, check `~/.agents/skills/setup-{provider}/` or `.claude/skills/setup-{provider}/`. If missing, surface: `Sub-skill /setup-{provider} not yet implemented. Plan reference: ya-enchanted-bird.md Phase {N}.` Mark provider `pending`, continue to next. Do not fabricate steps.
**First seen:** 2026-05-24.

### G3: Idempotency silent overwrite

**Symptom:** developer re-runs `/setup-providers` to "fix one thing" and their existing Supabase project ref is replaced with a new project.
**Why it happens:** orchestrator assumes pristine fork.
**Correct pattern:** `scripts/smoke.sh check_existing_config` runs FIRST. If `NEXT_PUBLIC_SUPABASE_URL` is non-localhost, OR `.vercel/` exists, OR `RESEND_API_KEY` is set, ask via `AskUserQuestion`: re-configure / skip (mark `external`) / abort. `--force` overrides but only when the user types it.
**First seen:** 2026-05-24.

### G4: Logs leak env values

**Symptom:** debugging output prints `NEXT_PUBLIC_SUPABASE_URL=https://abc123.supabase.co` or worse, the actual key.
**Why it happens:** shell scripts default to printing `$VAR` for diagnostics.
**Correct pattern:** `scripts/smoke.sh` uses `log_redacted` and `check_env_var`. Both print `VAR_NAME: SET` or `VAR_NAME: MISSING` only; never the value. If a sub-skill needs to verify a value, it does so internally via `curl` with `Authorization: Bearer "$VAR"` (the value never enters stdout).
**First seen:** 2026-05-24.

### G5: `supabase status --output env` returns LOCAL keys

**Symptom:** orchestrator pulls Supabase keys via `supabase status --output env` after `supabase link` and writes localhost-only values to a remote-targeted `.env.local`.
**Why it happens:** `supabase status` reports the local stack state, even after `link`. Remote keys come from a different command (verify at Phase 2 build: candidate is `supabase projects api-keys --project-ref {ref}`).
**Correct pattern:** in Phase 2, the sub-skill builder validates the correct command against `supabase --help` output BEFORE coding the step. Do not assume.
**First seen:** 2026-05-24 (flagged in plan review).

### G6: `app_role` claim silently absent (hook env not loaded / hook not enabled remotely)

**Symptom:** login works everywhere, but the JWT carries no `app_role` claim: **admins get bounced out of `/admin` by the proxy edge-gate** (fail-safe: absent claim = non-admin, ADR-0129) while standard users and login redirects keep working (those degrade to DB round-trips), so the breakage hides until an admin complains.
**Why it happens:** two distinct causes. (a) Local: GoTrue reads `GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_*` only at `supabase start`; a `db reset` or `docker restart` does NOT reload it. (b) Remote: `config.toml` does not apply; the hook must be enabled manually in Dashboard > Authentication > Hooks (Step 4c). Bonus trap: an orphan `supabase db reset` (abandoned on timeout) keeps running in the background and races the schema in and out — `pkill -f "supabase db reset"` before re-checking.
**Correct pattern:** after any hook/config change locally run `supabase stop && supabase start`; on remote walk Step 4c. Always verify with `scripts/smoke.sh smoke_app_role_claim` (fails loudly with per-environment remediation). Full detail: `docs/fork-guide.md` ("`app_role` JWT claim").
**First seen:** 2026-06-08 (role-jwt-routing Phase 1 verification).
