---
ID: ADR-0077
TITLE: Audit Log Placement: Server Action Layer, Not Inside SECURITY DEFINER RPCs
AI_CONTEXT: Load when designing a new SECURITY DEFINER RPC that mutates user data and needs an audit trail, or when reviewing audit log coverage across the storage, auth, or admin domains.
DEPENDENCIES: []
---

# 0077. Audit Log Placement: Server Action Layer, Not Inside SECURITY DEFINER RPCs

**Date:** 2026-05-01
**Status:** accepted

## Context and Problem Statement

Wave 2A added 3 SECURITY DEFINER RPCs for `user_files` (`create_user_file`, `confirm_user_file`, `soft_delete_user_file`). The open question was whether audit log inserts should live inside the RPC (atomic with the mutation) or be called from the TypeScript server action after `rpc()` returns. The plan suggested RPC-side atomicity, but a sweep of existing RPCs (`upsert_legal_page`, `deactivate_user`, `update_brand_settings`, `update_user_app_role`, `complete_onboarding`) showed every one of them delegates audit logging to the TS caller.

## Considered Options

- **Audit in server action layer (TS, post-rpc).** The RPC mutates and returns. The TS server action calls `logAudit()` after the `rpc()` resolves. Matches the convention used everywhere else in the codebase.
- **Audit inside the RPC (atomic with mutation).** A single PL/pgSQL transaction wraps both the `UPDATE` and the `INSERT INTO audit_logs`, guaranteeing the audit row exists if and only if the mutation succeeded. Cannot diverge under crash-between-calls failure modes.

## Decision Outcome

**Chosen:** Audit in server action layer. Codebase consistency outweighs strict atomicity for general-purpose mutations. Three concrete reasons: (1) double-logging on convention drift is a higher-frequency real-world bug than the crash window between `rpc()` returning and `logAudit()` running, (2) the TS layer can enrich audit context with request-scoped data (IP, user agent, request ID) that the RPC cannot easily access, (3) one consistent pattern reduces onboarding cost for forkers of the template.

### Consequences

- New SECURITY DEFINER RPCs in this codebase MUST NOT call `log_audit_event` internally. The TS server action is responsible for audit logging post-`rpc()`.
- Any RPC that needs strict atomicity (e.g., a future financial-transaction RPC where the audit row is part of the legal record) is an explicit exception. The exception must be documented inline in the RPC body and use a single SQL transaction wrapping both the mutation and the audit `INSERT`.
- The `restrict_logging_grants` migration that revoked `log_audit_event` from `authenticated` does not block this pattern. TS server actions run with `service_role` (or with the user's session for non-privileged paths), and `logAudit()` already routes through the correct path.
- Reviewers should flag any new RPC that includes `PERFORM public.log_audit_event(...)` as inconsistent with this ADR unless the inline justification is present.
