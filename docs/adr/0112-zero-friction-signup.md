# ADR-0112: Sign-up does not require confirming the email

Accepted, 2026-05-26.

## Context

Confirming the email before the first use was friction the owner did not want by default.

## Decision

`enable_confirmations = false`. The user enters the app right after sign-up, and the welcome email is still sent.

## Consequences

- The email address is not verified before first use. A fork that needs that, such as a fintech, sets it to
  `true`; the "check your email" page and its flow already work.
- The confirmation test runs only with `E2E_CONFIRMATIONS=1`.
