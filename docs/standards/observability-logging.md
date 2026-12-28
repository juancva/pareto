# Observability and logging

## 1. Two layers

| Layer                         | State     | What it does                                                                                         |
| ----------------------------- | --------- | ---------------------------------------------------------------------------------------------------- |
| `apps/web/lib/logging/`       | Always on | Writes to tables of our own database, so a project keeps its records without an outside service      |
| `apps/web/lib/observability/` | Optional  | PostHog: errors that must reach a person, product analytics, session replay. Starts with its key set |

- PostHog is off on localhost. `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` turns it on for a check. In the browser it also needs the person's consent.
- The browser cannot write to the log tables: their functions run only for `service_role`, so nobody can flood them with a public key. A browser failure goes only to PostHog, and without PostHog it leaves no record.
- `QueryProvider` reports a failed mutation whose hook has no `onError`. A hook with its own `onError` calls `reportFailure()` there, or nobody hears of the failure. The browser also reports what nobody caught.
- Never import `posthog-js` or `posthog-node` outside `apps/web/lib/observability/`. In an Edge Function, use `trackError`.
- There is no health endpoint and no correlation id. Do not write code that assumes them.

## 2. Logging on the server

| Function                                      | When                                                                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `logError(source, message, context?, opts?)`  | Every server `catch` that handles an error. No check finds a missing one: look for it in review            |
| `logAudit({ userId, action, entityType, … })` | Admin actions and changes that matter ([who writes the row](backend-layers.md#mutation-routing-and-audit)) |
| `logIntegration({ service, direction, … })`   | Calls to an outside service                                                                                |

- `{ alert: true }` in `opts` also sends the error to PostHog, for a failure that a person must know about. Do not call `reportError()` as well.
- `void logError(...)` is safe: the module keeps the server alive until the row and the alert are out. Do not wrap it in `after()`. Outside that module, pass a PostHog promise to `keepServerAliveUntil()` (`apps/web/lib/logging/keep-server-alive.ts`), or the response can end first and lose the event.
- `captureExceptionImmediate` of `posthog-node` takes the distinct id second and the properties third. Properties passed second are lost without an error.
- An error that a visitor can cause at will goes through `logVisitorError` (`apps/web/lib/logging/log-visitor-error.ts`), which keeps 20 a minute for each source and address in each server instance. `logError` has no such limit.
- One message alerts at most ten times a minute in each instance. Alerts are grouped by source and message through `$exception_fingerprint`; without it PostHog would put all of them in one issue and notify only the first. An uncaught error is grouped by route, name and crashing function instead, because a visitor can choose its message.

## 3. Personal data

Send to PostHog the UUID of a person, never an email, a phone or a name.

Every function in `apps/web/lib/logging/index.ts` cleans its payload, so do not call `sanitize()` before one. Call it yourself only when you save user data by another path. The rules are in `apps/web/lib/sanitization/`, and `apps/web/tests/unit/logging/sanitizer.test.ts` covers them. What you cannot guess:

- A key that contains one of the words in `keys.ts` (`token`, `phone`, `address`, `_key`) loses its value. An `email` key is masked as `jua***@example.com`, or removed with `LOG_STRICT_PII=true`.
- The query of a URL is removed from a message, not from a string in the context: do not put a full URL there.
- The database keeps UUIDs, short IDs and IP addresses. PostHog receives none of them from an error report.
- `logAudit` keeps a full email only with `unsafeAuditFullEmail`. Only the email change by an admin uses it, because a masked address cannot show whether someone took over the account.
- Session replay hides every text and input, but a photo still shows: put `ph-no-capture` on an image that must not.
- Automatic capture sends the tag and position of what was clicked, never its text. To count one button, send a named event.
- The feature flag request of PostHog does not go through our filter. It masks only the parameters in `PERSONAL_QUERY_PARAMETERS` (`apps/web/lib/observability/scrub-event.ts`).
- Edge Functions do not have this cleaning. `logger` and `trackError` hide email addresses and nothing else, so never pass them a token or a link. With `NEXT_PUBLIC_POSTHOG_KEY` in the function secrets, `trackError` also alerts PostHog, with the message and without the context.

## 4. Errors: one code, one text

`packages/db/src/errors.ts` (`@repo/db/errors`) is the only place that turns a failure into something a person reads. One stable code for each failure, one text for each code (`ERROR_TEXT`). Never branch on the text of a message, and never write an error text in a hook or a component.

| Where                        | Use                                                                 | What it does                                                                                  |
| ---------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Hook or storage call         | `throw toAppError(error)`                                           | Provider code to our code; the original stays in `cause`                                      |
| Server Action                | `withAction`, or `failAction(source, error)` outside it             | Logs the detail and returns `{ code, reference? }`, never a text                              |
| Page that must throw         | `throw failPage(source, error)`                                     | Logs first, so `onRequestError` does not log it again                                         |
| Hook over an action          | `unwrapAction(await action(...))` (`apps/web/lib/actions/types.ts`) | Throws the `AppError` of a refused action                                                     |
| Client `catch`               | `errorText(reportFailure(source, error))`                           | Reports once and gives the text to show. If the hook already reports, only `errorText(error)` |
| Failure kept from the person | `reportHiddenFailure(source, error)`                                | Also reports the codes that `reportFailure` skips because the person fixes them alone         |

`reportFailure`, `failAction` and `failPage` live in `apps/web/lib/errors/`.

- **New failure:** add the code to `ERROR_TEXT` and, if a provider sends it, one line to `PROVIDER_CODES`. An Edge Function keeps its own envelope codes; map them there too.
- **Unknown failure:** the code is `unexpected`, the text is generic and it carries a short reference. On the server: `select * from system_logs where context->>'reference' = 'AB12CD34'`. In the browser, it is the `reference` property in PostHog.
- **Uncaught on the server:** `onRequestError` in `apps/web/instrumentation.ts` logs it with the reference that the error screen shows, and alerts.
- **One alert for each error:** the server alerts when the code is `unexpected` or `unavailable`, and the browser does not repeat it. Any other code is only logged on the server, and the browser reports it unless the person can fix it.
- **Error screens:** `apps/web/app/error.tsx` covers every route and `global-error.tsx` a crash of the root layout. An `error.tsx` you add uses `useReportBoundaryError()`, Retry and the reference.

What never reaches the person: SQL errors, names of tables or columns, stack traces, which half of a login is wrong, and that an email has no account. Say exactly what happened only when the person can fix it.

An optional lookup that finds nothing answers 200 with null, not 404, because clients treat 404 as an error. A conflict with a newer version answers 409, a rejected value 422, and a limit 429 with `Retry-After`.
