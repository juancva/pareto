---
ID: ADR-0120
TITLE: Full-Fidelity Email in the Audit Trail (unsafeAuditFullEmail)
AI_CONTEXT: Load when working on email-change auditing, the audit_logs before/after payload, the logAudit exemptEmail option, or the account-deletion / GDPR-erasure flow. Records WHY changeUserEmailAction stores the full old + new email in the KEEP-forever audit_logs (a deliberate exception to the email-sanitization default) and the right-to-be-forgotten obligation it creates.
DEPENDENCIES:
  - docs/decisions/0119-log-retention-and-purge.md
TECH: [supabase, nextjs, postgres]
---

# 0120. Full-Fidelity Email in the Audit Trail (unsafeAuditFullEmail)

**Date:** 2026-05-31
**Status:** accepted
**Relates to:** ADR-0119 (log retention: `audit_logs` is KEEP-forever). Extends the logging-sanitization default (`SENSITIVE_KEYS` redaction in `packages/.../scrub.ts`).

## Context

The logging layer redacts sensitive fields (email, tokens, secrets) by default via key-name
matching, so a leaked log never carries PII. Email-change is the one flow where that default
is wrong for the audit record: the entire point of auditing an email change is to know which
address changed to which. A redacted `before/after` of `***@*** -> ***@***` is forensically
useless: it cannot answer "did an attacker move this account to their own mailbox?".

`audit_logs` is admin-only-read, append-only (`enforce_append_only` trigger), and KEEP-forever
(ADR-0119). It is the forensic record, not an analytics stream.

## Decision

`changeUserEmailAction` (and ONLY that action) writes the FULL old + new email into the
`audit_logs` before/after payload, via an explicit `unsafeAuditFullEmail` flag on the
`AuditEventPayload` that `logAudit` honors through an `exemptEmail` option. The "unsafe" prefix
is deliberate: it forces the caller to acknowledge it is opting out of the redaction default,
and it makes every such site greppable.

- The exemption is scoped to a single, security-relevant action, not a global toggle.
- All other `logAudit` calls keep the redaction default.
- The full email lands only in `audit_logs` (admin-only, append-only), never in
  `system_logs` / `analytics_events` / `integration_logs`.

## Consequences

**Positive:** the email-change audit is forensically complete; an account-takeover via email
change is fully reconstructable from the trail.

**Negative (the obligation this creates):** persisting the full email in a KEEP-forever table
creates a GDPR right-to-be-forgotten (Art. 17) obligation. The account-deletion flow MUST
eventually anonymize the email fields inside `audit_logs` for the deleted user (the rest of the
audit row can stay for integrity; the PII must be scrubbed or tokenized). This is registered as
a DEBT item in `docs/product/app-snapshot.md` App Health so it is not lost. Until that flow
exists, a fork with strict GDPR scope must implement the anonymization before going to
production with real users.

**Why accept the debt now:** the immediate forensic value of a complete email-change trail
outweighs the deferred compliance work, and the KEEP-forever + append-only guarantees (hardened
in this same effort: the purge bypass can no longer reach `audit_logs`, ADR-0119 follow-up) mean
the data is tamper-evident in the meantime. The erasure path is additive and can ship later
without re-opening this decision.
