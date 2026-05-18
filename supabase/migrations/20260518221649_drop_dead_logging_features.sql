-- Drop dead logging features from the template baseline.
--
-- Removes:
--   stripe_webhook_events table + check_and_record_webhook_event RPC.
--   Reason: template is auth-only (per CLAUDE.md). Stripe scaffold under
--   supabase/functions/_examples/stripe-webhook/ is being removed in
--   the same branch. Forks adding real Stripe billing will recreate
--   the idempotency ledger when they wire the webhook handler.
--
-- KEEPS (initially planned to remove, but kept after discovering real callers):
--   integration_logs + log_integration_event(): wired in apps/web/lib/email/
--   for Resend send tracking (success, error, exception with durationMs).
--   ADR-0094 amended on the same branch to reflect the corrected scope.
--
-- Specs preserved for on-demand reinstallation in project memory
-- (see ~/.claude/projects/.../memory/removed-features-knowledge.md).
--
-- Validated pre-drop:
--   - No FK constraints reference stripe_webhook_events (grep "REFERENCES").
--   - No seed (supabase/seed.sql) or test fixtures populate the table.
--   - No callers of check_and_record_webhook_event outside the deleted
--     _examples/stripe-webhook/ scaffold.
--
-- Rollback path:
--   Recreate the dropped objects from the spec in
--   ~/.claude/projects/-Users-juancamilovasquezardila-code-pareto/memory/
--   removed-features-knowledge.md (Stripe section). Full DDL preserved.

BEGIN;

-- check_and_record_webhook_event is a plpgsql RPC that INSERTs into
-- stripe_webhook_events. CASCADE on the table does not remove it
-- (plpgsql bodies are not validated at compile time), so we drop it
-- explicitly to avoid leaving an orphan function pointing to a
-- non-existent table.
DROP FUNCTION IF EXISTS public.check_and_record_webhook_event(text, text);

-- Drop the table. CASCADE removes policies, indexes, and grants.
-- (Validated: no FKs point in, no dependent views.)
DROP TABLE IF EXISTS public.stripe_webhook_events CASCADE;

COMMIT;
