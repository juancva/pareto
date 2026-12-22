# ADR-0123: The audit log of an email change keeps both full addresses

Accepted, 2026-05-31.

## Context

Logs mask emails. For an email change, a masked before and after cannot show whether an attacker moved the account.

## Decision

`changeUserEmailAction`, and only that action, stores both addresses in `audit_logs` through the
`unsafeAuditFullEmail` flag. The name is meant to be alarming and easy to search for.

## Consequences

- `audit_logs` is kept forever, so an erasure request must also anonymize those addresses. That is not built: a
  fork under GDPR must add it before it has real users.
