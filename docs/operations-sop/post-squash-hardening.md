# Post-Squash Hardening Verification

`supabase db dump` (pg_dump) silently drops, on every squash: the current policies of `storage.objects`
(`scripts/squash-to-main.sh` copies the older ones from the baseline on `main`), function EXECUTE grants,
anon least-privilege revokes, broadcast-topic ACLs, the `cron.job` rows that schedule the
log purge, the `app_settings` rows the code requires and the `storage.buckets` rows with their limits. Grants regressed in two squashes
(2026-05-19, 2026-05-24); the cron jobs were missing until 2026-12-22. This runbook is the
manual guard plus its automated probe.

Mechanism (which grants, why pg_dump drops them): the `PROJECT_STANDARDS.md`
(`database`), ADR-0009. This file is the WHAT and the step-by-step.

## When to run

- After every squash (the squash-to-main flow).
- Before committing a squashed baseline to `main`.
- The probe is already wired into `scripts/squash-to-main.sh` Step 2; run it manually only
  when squashing by hand or when a deploy fails on a permission error.

## Procedure

1. Squash with `scripts/squash-to-main.sh`, which resets the local database and runs the probe. Never use
   `supabase migration squash`: it orders tables wrongly.
2. By hand, run the probe (it RAISEs EXCEPTION on any regression, so psql exits non-zero):
   ```bash
   docker exec -i supabase_db_pareto psql -U postgres -d postgres \
     < scripts/verify-post-squash-hardening.sql
   ```
   Forks: replace `pareto` with the `project_id` in `supabase/config.toml`.
3. Green (exit 0): the squashed baseline is safe. Proceed with `git merge --squash dev`.
4. Red (non-zero exit, assertion message names the missing grant or topic): the squash
   dropped a primitive. Do NOT commit. Re-apply the missing grant in a migration that
   sorts AFTER the squashed baseline, reset, and re-run the probe until green.

## Extending the probe

When you add a new internal `SECURITY DEFINER` function or a new broadcast topic, add it
to the relevant array in `scripts/verify-post-squash-hardening.sql` (class A, D1, or the
topic list). Otherwise the next squash can drop its grant without the probe noticing. Class C
reads every policy on `storage.objects` by itself; only the public read of `app-assets` is exempt.

## Cross-refs

- Probe: `scripts/verify-post-squash-hardening.sql`
- Squash flow: `scripts/squash-to-main.sh`
- Mechanism + grant rationale: `PROJECT_STANDARDS.md` (`database`), ADR-0009
