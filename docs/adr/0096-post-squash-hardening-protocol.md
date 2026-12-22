# ADR-0096: A hardening migration follows every squash

Accepted, 2026-05-22.

## Context

`supabase db dump` loses settings without warning. It grants functions back to `anon` and `authenticated`, and it
skips policies outside `public`, such as the ones on `realtime.messages`. A squash once removed both, and realtime
went silent. Includes the former ADR-0095.

## Decision

Every squash that uses a dump:

1. Records grants, policies in other schemas and storage roles before it starts.
2. Adds a repeatable hardening migration that restores them, in the same commit as the new baseline.
3. Passes `scripts/verify-post-squash-hardening.sql` before the commit. `scripts/squash-to-main.sh` runs it.

For a small change, editing the baseline by hand avoids the problem.

## Consequences

- A new internal function must be added to the check, or the next squash can expose it unnoticed.
- Steps: `docs/operations-sop/post-squash-hardening.md`.
