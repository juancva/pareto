# ADR-0110: Email links pass through a route that creates the session

Accepted, 2026-05-25.

## Context

With email confirmation on, the confirmation link left the user logged out, password recovery said "Link
expired", and consent was never recorded.

## Decision

- `emailRedirectTo` points to `/callback`, never to the final page. Only `/callback` and `/confirm` create the
  session.
- The update-password page reads the recovery signal from the URL on the server, because the browser client
  removes it. Without that signal the form stays locked, so a normal session cannot use it.
- Sign-up adds `consent=1` to the link, and the consent is recorded once the session exists.

## Consequences

- A custom email template that drops the query parameters also drops the consent, without an error.
