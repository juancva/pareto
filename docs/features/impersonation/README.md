---
TITLE: Impersonation
AI_CONTEXT: Load when implementing run-as or admin support tools.
DEPENDENCIES:
  - ../../context/domain-rules/roles-permissions.md
TECH:
  - supabase
  - nextjs
STATUS: not-implemented
---

# Impersonation

Not implemented yet. Document here when impersonation is built.

## What to Document

- Run-as flow: how admin enters impersonation mode
- Audit logging: every action during impersonation is logged with both admin and target user
- Permission guards: who can impersonate whom (role hierarchy)
- UI indicators: visual banner showing impersonation is active
- Exit flow: how to safely end impersonation session
- Restrictions: what actions are blocked during impersonation (e.g., changing password)

## Related Standards

- See `.claude/skills/project-standards/reference/supabase-rpc-rls.md`
