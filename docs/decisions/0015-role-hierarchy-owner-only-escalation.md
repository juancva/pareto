---
ID: ADR-0015
TITLE: Role hierarchy enforcement — owner-only escalation
AI_CONTEXT: Load when discussing assign_role(), role assignment, privilege escalation, or org ownership transfer
DEPENDENCIES:
  - archive/0013-two-tier-role-system.md
  - 0011-rls-strategy.md
---

# 0015. Role hierarchy enforcement — owner-only escalation

**Date:** 2026-03-15
**Status:** accepted

## Context and Problem Statement

`assign_role()` allowed any org admin to assign any role slug including `'owner'`, enabling privilege escalation — an admin could promote themselves (or others) to owner, gaining full control of the organization. Full review identified this as Critical severity.

## Considered Options

- **No hierarchy enforcement** — trust admins not to assign owner role. Simple but insecure; a single compromised admin account can take over an organization.
- **Hardcoded owner check in assign_role()** — only users with `'owner'` role can assign `'owner'` to others. Minimal complexity, covers the critical case.
- **Full permission matrix table** — a `role_permissions` table defining which roles can assign which. Flexible but overengineered for a boilerplate with three fixed roles.

## Decision

**Only users with `'owner'` role in an organization can assign the `'owner'` role to others.** Org admins can assign all other roles (`admin`, `member`). Role slugs are normalized to lowercase (`lower()`) for case-insensitive matching inside `assign_role()`.

## Consequences

- Role assignment follows a hierarchy: owner > admin > member. Admins cannot escalate to owner.
- Future role additions must consider this hierarchy — new privileged roles need explicit checks in `assign_role()`.
- The pattern is extensible: add more `IF` checks as roles are added, or graduate to a permission matrix table if role count grows beyond 5.
- Ownership transfer is an intentional act by the current owner, not something any admin can do unilaterally.
