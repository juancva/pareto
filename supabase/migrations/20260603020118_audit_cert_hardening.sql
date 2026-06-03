-- Audit-cert hardening (Fase 2 remediation): S2 + S1 + D4
--
-- Three independent, reversible, non-destructive changes surfaced by the
-- zero-bugs certification audit (docs/qa/2026-06-02-audit-cert-findings.md).
-- Forward-only; re-running is safe (REVOKE of an absent privilege is a no-op,
-- COMMENT re-statements are idempotent).
--
-- NOT INCLUDED (deliberate): D2 (factor the 5 purge_* functions into a generic
-- _purge_table(regclass, int) helper). A generic regclass purge primitive would
-- let the app.purge_context GUC bypass apply to ANY table, regressing the P3-2
-- security invariant that ONLY 5 tables are purgeable (audit_logs + user_consents
-- are KEEP-forever, structurally enforced today by the absence of any generic
-- purge path). The 5-function duplication encodes that invariant; DRY does not
-- trump it. See docs/product/app-snapshot.md (App Health) for the rationale.

-- =============================================================================
-- S2: REVOKE table privileges on public.profiles FROM anon (least-privilege).
-- =============================================================================
-- The squashed baseline emitted GRANT ALL ON profiles TO anon (pg_dump default).
-- RLS already neutralizes it (profiles_select / profiles_update are
-- {authenticated}-only; profiles_insert WITH CHECK is false, so no client role
-- can INSERT -- the row is created by the SECURITY DEFINER auto_create_profile
-- trigger running as the table owner). anon therefore has ZERO legitimate access
-- to profiles; the table grant is dead privilege. Verified 2026-06-02:
--   - pg_policies: no anon-scoped policy on profiles.
--   - profiles_insert.with_check = false (blocks all client INSERT).
-- authenticated is intentionally LEFT in place: profiles_select/update are
-- {authenticated} and may be evaluated on the direct-table path.
REVOKE ALL ON TABLE "public"."profiles" FROM "anon";

-- =============================================================================
-- S1: narrow the confirm_user_file T3-5 comment (it overstated the gap).
-- =============================================================================
-- The prior comment implied file ownership was unverified. It is NOT: RLS on
-- user_files restricts the confirmable row to its owner. The real (narrower) gap
-- is only that the TARGET entity (p_entity_id) is not verified to belong to the
-- caller. Comment-only; logic unchanged.
COMMENT ON FUNCTION "public"."confirm_user_file"("p_file_id" "uuid", "p_entity_type" "text", "p_entity_id" "uuid") IS
'Confirms a previously created user_files row by linking it to an entity. Idempotent: re-confirming the same entity returns was_idempotent=true. Consumer: packages/storage/src/file.ts (linkFile). KNOWN GAP (T3-5): file ownership IS enforced (RLS on user_files restricts the row to its owner); the only unverified link is that the TARGET entity (p_entity_id) belongs to the caller. Deferred until an entity-ownership API lands.';

-- =============================================================================
-- D4: document the latent N+1 hazard on get_email_delivery_status.
-- =============================================================================
-- The function is a single-id scalar lookup (one email_id -> one status). It is
-- correct for the admin email-detail view. The latent hazard: a fork that builds
-- a LISTING and calls this per row gets N separate email_events scans (N+1). The
-- minimal, non-speculative fix is to warn callers here (a batch SET-returning
-- variant would be YAGNI: no listing exists today). Comment-only; logic unchanged.
COMMENT ON FUNCTION "public"."get_email_delivery_status"("p_email_id" "text") IS
'Derives the current delivery status for an email_id from public.email_events by event-type PRECEDENCE (not arrival order), so out-of-order webhook delivery is safe: a late bounce still outranks an earlier-recorded delivered. Precedence (highest wins): complained > bounced > opened > clicked > delivered > delivery_delayed > sent. Returns the highest-precedence event present, or NULL if none. Replaces a mutable status column because email_logs is append-only. SECURITY DEFINER + assert_internal_role gate; service_role-only EXECUTE (anon + authenticated revoked by 20260531032538_anon_grant_least_privilege). PERF (N+1 hazard): this is a single-id scalar lookup. Do NOT call it per row in a listing; for batches, LATERAL-join public.email_events directly with the same precedence ORDER BY + LIMIT 1, or add a set-returning batch variant when a listing is actually built.';
