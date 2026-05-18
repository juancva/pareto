-- Drop dead logging features from the template baseline.
--
-- Removes:
--   1. log_integration_event() RPC + integration_logs table
--      Reason: zero callers across apps/ and packages/. Standard prescribed
--      use for every external API call but nothing was wired.
--   2. stripe_webhook_events table
--      Reason: template is auth-only (per CLAUDE.md). Stripe scaffold under
--      supabase/functions/_examples/stripe-webhook/ is being removed in
--      the same branch. Forks adding real Stripe billing will recreate
--      the idempotency ledger when they wire the webhook handler.
--
-- Specs preserved for on-demand reinstallation in project memory
-- (see ~/.claude/projects/.../memory/removed-features-knowledge.md).
--
-- Validated pre-drop:
--   - No FK constraints reference integration_logs or stripe_webhook_events
--     (grep "REFERENCES" in baseline returned zero matches).
--   - No seed (supabase/seed.sql) or test fixtures populate these tables.
--   - No callers of log_integration_event in apps/, packages/, or
--     supabase/functions/ after the matching code-removal commits land.
--
-- Rollback path:
--   Recreate the dropped objects from the spec in
--   ~/.claude/projects/-Users-juancamilovasquezardila-code-pareto/memory/
--   removed-features-knowledge.md. The full DDL (table, RPC, indexes,
--   policies, grants) is preserved verbatim.

BEGIN;

-- Drop RPCs first (depend on the tables that follow).
DROP FUNCTION IF EXISTS public.log_integration_event(
  text, text, integer, text, text, integer
);
-- check_and_record_webhook_event is a plpgsql RPC that INSERTs into
-- stripe_webhook_events. CASCADE on the table does not remove it
-- (plpgsql bodies are not validated at compile time), so we drop it
-- explicitly to avoid leaving an orphaned function pointing to a
-- non-existent table.
DROP FUNCTION IF EXISTS public.check_and_record_webhook_event(text, text);

-- Drop tables. CASCADE removes policies, indexes, and grants.
-- (Validated: no FKs point in, no dependent views.)
DROP TABLE IF EXISTS public.integration_logs CASCADE;
DROP TABLE IF EXISTS public.stripe_webhook_events CASCADE;

COMMIT;
