---
TITLE: Edge Functions Inventory
AI_CONTEXT: DRY Guard -- check before creating any new Edge Function.
DEPENDENCIES:
  - ./db-functions.md
TECH:
  - supabase
  - nextjs
STATUS: active
---

# Edge Functions Inventory

## Edge Functions (Shipped)

| Function     | Description                                                                                                                                          | Trigger   | Auth Type                                  | File                             |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------ | -------------------------------- |
| `send-email` | Sends transactional emails via Resend; accepts `{ to, subject, react_template, props }` JSON body; logs delivery to `email_logs` via `log_email` RPC | HTTP POST | Service role JWT (called server-side only) | `supabase/functions/send-email/` |

## Related Standards

- See `agent-os/standards/supabase/edge-function-design.md`
- See `agent-os/standards/supabase/edge-function-organization.md`
