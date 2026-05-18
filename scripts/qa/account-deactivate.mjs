#!/usr/bin/env node
/**
 * account-deactivate — PLAN-ONLY (feature removed on this branch)
 * ----------------------------------------------------------------
 * Migration 20260508130000_drop_deactivate_my_account.sql drops
 * public.deactivate_my_account() and removes the Danger Zone UI
 * (apps/web/components/account/danger-zone.tsx) from the template.
 *
 * Self-service deactivation is a fork-decision feature (product-specific
 * support workflow, retention policy, audit requirements) and is NOT
 * part of the base template on branch feat/adr-0082-audit-deferral.
 *
 * Admin-driven deactivation (deactivate_user / reactivate_user RPCs) remains.
 * Those are tested separately under admin flows.
 *
 * NO E2E script is written for this flow. This file exists as a deliberate
 * placeholder so the overnight QA run has an explicit record of why the
 * script is absent rather than missing silently.
 *
 * To add this test in a fork that re-enables the feature:
 *   1. Restore danger-zone.tsx component.
 *   2. Re-create deactivate_my_account() RPC.
 *   3. Replace this file with a real flow that:
 *        - clicks "Deactivate account" in the Danger Zone card
 *        - confirms the dialog
 *        - asserts profiles.is_active = false + deactivated_at set
 *        - asserts session is invalidated (redirect to /login)
 *        - asserts audit_logs entry action = 'user.deactivated'
 */

console.log('[account-deactivate] SKIP — feature removed on feat/adr-0082-audit-deferral');
console.log('[account-deactivate] See: supabase/migrations/20260508130000_drop_deactivate_my_account.sql');
process.exit(0);
