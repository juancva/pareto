# ADR-0109: Email tests read the real email from Mailpit

Accepted, 2026-05-25.

## Context

A test of sign-up or password recovery needs the link that arrives by email. Forks must not need a paid service
to run the tests.

## Decision

The app sends the email for real, Mailpit (included in local Supabase) catches it, and the test reads it through
Mailpit's API and follows the link. `auth.admin.generateLink` is not a substitute: it sends nothing, so it proves
nothing about the email.

## Consequences

- Tests poll for the message instead of waiting a fixed time, and use a unique address each.
- Delivery through the real provider is not covered. Check it by hand after setting up a domain.
