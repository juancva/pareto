# ADR-0093: `handleError` shows only messages from an allowlist

Accepted, 2026-05-17.

## Context

`handleError` showed the message of any `Error`, trusting hooks to have cleaned it. One hook that forgot would
show table names or query hints to the user.

## Decision

`packages/db/src/errors.ts` shows a message only if it belongs to `ERROR_MESSAGES` or `AUTH_ERROR_MESSAGES`.
Anything else becomes the generic message and the original is reported. Validation errors are sanitized too.

## Consequences

- To show a new message, add it to one of those maps. A string written in a hook will not appear.
