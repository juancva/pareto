---
ID: ADR-0016
TITLE: revoke_role Owner-Only Parity with assign_role
AI_CONTEXT: Load when modifying assign_role, revoke_role, or role escalation logic in user_roles.
DEPENDENCIES: [decisions/0015-role-hierarchy-owner-only-escalation.md]
---

# 0016. revoke_role Owner-Only Parity with assign_role

**Date:** 2026-03-15
**Status:** accepted

## Context and Problem Statement

`assign_role` was hardened (ADR-0015) to require the caller to hold the owner role before assigning it. `revoke_role` lacked the same check — any org admin could strip the owner role from any user, including the last owner of an organization. This created a privilege escalation path where an org admin could orphan an organization by removing all owners.

## Considered Options

- **Symmetric owner-only check in revoke_role** — mirror the guard from `assign_role`: only callers with an active owner role in the org can revoke the owner role.
- **Asymmetric enforcement** — keep admin-can-revoke behavior, restrict only assignment. Simpler but leaves a clear escalation path.

## Decision Outcome

**Chosen:** Symmetric owner-only check — added the same `p_role_slug = 'owner'` guard to `revoke_role`, plus `lower()` normalization on the slug input for case-insensitive safety.

### Consequences

- Role escalation rules are now fully symmetric: assign and revoke of sensitive roles require the same privilege level.
- Future role guards must be applied to both `assign_role` and `revoke_role` whenever a role-specific restriction is added to one.
- Last-owner guard added: `revoke_role` counts active owners before revoking — prevents orphaning an org with zero owners (no recovery path without superadmin).
