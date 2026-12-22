# ADR-0028: Two role columns on profiles, no role tables

Accepted, 2026-03-28.

## Context

Roles lived in a `roles` table and a `user_roles` junction. A user never holds two roles in one organization,
so the junction only added joins and ambiguity. Includes the former ADR-0015.

## Decision

- `profiles.app_role` is `admin` or `standard`. `profiles.org_role` is `owner`, `admin` or `member`.
- Each is one column with a closed set of values, not several booleans. The roles exclude each other, so
  `is_owner = true, is_admin = false` must be impossible to store. A boolean is right only for something
  independent of the role, such as "suspended".
- `owner` is the top organization role, not a separate flag, and needs no app-level twin.
- The base organization role is `member`, never `standard`: one says "belongs to this organization", the other
  is the type of platform account.
- Roles change only through `update_member_role()` and `update_user_app_role()`. Only an owner can promote to
  owner, and the last owner cannot be demoted.

## Consequences

- `protect_profile_fields()` blocks a direct update of either column.
- One user belongs to one organization. ADR-0118 covers the alternative.
