# ADR-0085: Consent is an append-only table, not a column on profiles

Accepted, 2026-05-09.

## Context

Sign-up must record that the user accepted the terms and the privacy policy. A boolean or a date on `profiles`
is simpler, but proves neither the version nor the moment. Includes the former ADR-0031.

## Decision

`user_consents` stores one immutable row per document and version, with IP and user agent. The choice is
asymmetric: a fork can replace the table with a boolean in one migration, but nobody can rebuild lost history.

- The feature is on when `NEXT_PUBLIC_TERMS_VERSION` is set.
- A failure to record consent is logged and does not block sign-up.
- Deleting a user keeps the row without the user id.

## Consequences

- Other consents (cookies, marketing) fit in the same table with a new document type.
- An erasure request must also cover this table.
