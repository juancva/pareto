---
status: accepted
date: 2026-03-28
---

# ADR-0031: GDPR consent recording architecture

## Context

The boilerplate needs Terms of Service and Privacy Policy consent tracking that is feature-flagged (off by default, forks activate via env var), GDPR Article 7 compliant (proof of consent), and non-blocking to the signup flow.

## Decision

- **Append-only table** (`user_consents`): no UPDATE/DELETE RLS policies. Consent records are immutable. `ON DELETE SET NULL` on user_id (retain anonymized records after user deletion for compliance audits).
- **SECURITY DEFINER RPCs**: `record_consent` (inserts with server-provided IP/user-agent) and `check_user_consent` (boolean check).
- **Server Action**: `recordConsent` in `lib/auth/server-actions.ts` reads real IP from `x-forwarded-for` and user-agent from headers. Not spoofable from client.
- **Feature flag**: `CONSENT_CONFIG.enabled` gated by `NEXT_PUBLIC_TERMS_VERSION` env var. When unset, T&C checkbox is hidden and no consent is recorded.
- **Error handling**: `Promise.allSettled` with `logError()` on failure. Consent recording does not block signup, but failures are logged to `system_logs` for audit trail.
- **DB SSoT**: Valid `document_type` values defined by CHECK constraint in migration. TypeScript types and RPC validation reference the DB as source of truth.

## Alternatives considered

- **Blocking consent** (signup fails if consent insert fails): rejected because signup should succeed even if consent service is temporarily unavailable. Logging provides the audit trail.
- **Client-side RPC** (no Server Action): rejected because IP address from client can be spoofed. Server Action reads real headers.
- **Separate legal_documents table**: rejected as over-engineering for a boilerplate. The `document_type` + `document_version` columns are sufficient.

## Consequences

- Forks get GDPR-ready consent infrastructure by setting one env var
- Consent records survive user deletion (anonymized, SET NULL)
- Failed consent recording is logged, not silently lost
- Legal placeholder pages at `/legal/terms` and `/legal/privacy` exist for T&C links
