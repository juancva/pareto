# Observability and logging

## Two layers

- A browser failure goes only to PostHog. Never grant the log functions to the browser: anyone could flood the tables with a public key.
- A mutation hook with its own `onError` calls `reportFailure()` there, or nobody hears of the failure.
- Never import `posthog-js` or `posthog-node` outside `apps/web/lib/observability/`. In an Edge Function, use `trackError`.

## Logging on the server

- Outside `apps/web/lib/logging/`, pass a PostHog promise to `keepServerAliveUntil()`, or the response can end first and lose the event.
- An error that a visitor can cause at will goes through `logVisitorError`: `logError` has no limit on rows.

## Personal data

Never send PostHog a name or a phone: the cleaning finds emails, not those. Name a person by UUID.

- The query of a URL is removed from a message, not from a string in the context: do not put a full URL there.
- Session replay hides every text and input, but a photo still shows: put `ph-no-capture` on an image that must not.
- In an Edge Function, `logger` and `trackError` hide emails, tokens and links, not a name or a 6-digit code: never pass them one.

## Errors: one code, one text

Never branch on the text of an error, and never write one in a hook or component: codes and texts live in `packages/db/errors.ts`.

- A refusal that is expected goes in `FIXED_BY_THE_PERSON`, or PostHog counts it as an error. `rate_limited` and `email_rate_limited` stay out: they can mean abuse.

What never reaches the person: SQL errors, names of tables or columns, stack traces, which half of a login is wrong, and that an email has no account. Say exactly what happened only when the person can fix it.

An optional lookup that finds nothing answers 200 with null, not 404.
