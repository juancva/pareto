# ADR-0119: Test users use @example.com

Accepted, 2026-05-31.

## Context

Seeds used `@test.com`, which is a real domain. Every email sent there bounces and hurts the sender's reputation.

## Decision

- Seed users use `@example.com`, which is reserved and never delivers, and share one password.
- Accounts that must receive real mail use plus-addressing on a domain the developer owns, configured in the
  ignored file `.claude/test-identity.local.yml`. They are never written in committed code.

## Consequences

- Unit tests that send nothing may keep other addresses.
- The list of users is in `docs/standards/testing-tooling.md`.
