# ADR-0077: Audit logs are written by the server code, not inside RPCs

Accepted, 2026-05-01.

## Context

An audit row can be written inside the RPC, in the same transaction, or by the TypeScript code after the RPC
returns. Includes the former ADR-0082.

## Decision

The server-side TypeScript writes it with `logAudit()` after the RPC succeeds. It knows the request (IP, user
agent), and one place avoids logging twice.

## Consequences

- A new RPC does not call `log_audit_event`. The exception is a mutation whose audit row must be atomic, such as
  a financial one; say so in a `WHY: ` comment.
- A crash between the RPC and `logAudit()` loses the row. Accepted.
- An RPC called straight from the browser has no server code to log it, so `update_my_profile` is not
  audited. A fork that needs full coverage (SOC 2, HIPAA) must add it.
