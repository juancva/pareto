# Observability & logging

**Scope:** DB-first logging layer, PostHog opt-in observability, sanitizer, error codes and their texts.
**Cross-links:** response envelope shape -> `supabase-rpc-rls.md` | security principles -> user skill `security-principles.md`

---

## 1. Two-layer architecture (ADR-0022)

| Layer         | Path                          | Status           | What it does                                                |
| ------------- | ----------------------------- | ---------------- | ----------------------------------------------------------- |
| DB logging    | `apps/web/lib/logging/`       | Always-on        | Persists to `system_logs`; no vendor dep; queryable via SQL |
| Observability | `apps/web/lib/observability/` | Opt-in (PostHog) | Error tracking, product analytics, session replay           |

The browser cannot write to the log tables: `log_event()` runs only for `service_role`, so nobody can flood them with a public key. Browser code reports a failure with `reportFailure()` (§ 5), which sends it to PostHog. No endpoint takes logs from a browser, so without PostHog a browser failure leaves no record.

PostHog is **OFF on localhost** by default. Set `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` for QA sessions.

```ts
// ✅ GOOD: always-on DB logging + opt-in observability
import { logError } from "@/lib/logging";

try {
  await sendInvoice(data);
} catch (error) {
  // DB, always-on. `alert` also sends it to PostHog, so do not call reportError() too.
  void logError("invoice.send", error.message, { orderId }, { alert: true });
}

// ❌ BAD: direct vendor import outside the layer
import posthog from "posthog-js"; // never outside lib/observability/
posthog.capture("error", { message: error.message });
```

---

## 2. Logging functions (apps/web/lib/logging/index.ts)

| Function                                      | Status        | When                                                                                                                 |
| --------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------- |
| `logError(source, message, context?)`         | **MANDATORY** | every server `catch` that handles an error; pass `{ alert: true }` as the fourth argument when a human must be paged |
| `logAudit({ userId, action, entityType, … })` | Recommended   | mutations, admin actions                                                                                             |
| `logIntegration({ service, direction, … })`   | Recommended   | external API calls                                                                                                   |

The log tables accept writes from the server only: their RPCs reject `anon` and `authenticated`. In a Client Component use `reportFailure()`.

`void logError(...)` is safe: the module hands each write to Next's `after()`, so the server stays alive until the row is written and its alert is delivered. Do not call `after()` around a logging call.

Skipping `logError()` in a server catch block is a defect. The other two are best-effort, instrument them whenever possible.

---

## 3. Observability functions (lib/observability/)

```ts
// Error reporting (apps/web/lib/observability/index.ts)
reportError(error: unknown, context?: Record<string, unknown>): Promise<void>
```

Track userId (UUID) only. **Never track PII** (email, phone, name) in events.

---

On the server these promises end when PostHog received the event, and they never reject. Outside the logging module, pass them to `keepServerAliveUntil()` (`apps/web/lib/logging/keep-server-alive.ts`), or the response can end first and lose the event.

`captureExceptionImmediate` of `posthog-node` takes the distinct id second and the properties third. Properties passed second are lost without an error.

## 4. Parameter sanitizer

Do not call `sanitize()` before a logging call: every function in `apps/web/lib/logging/index.ts` already runs it on its payload. Call it yourself only when you persist user data by another path. An exception to that rule needs the owner's approval, recorded as a count for that file in `approvedComments` (`oxlint.config.mts`) (`testing-tooling.md` § Lint and size limits); a comment alone does not authorize it.

**Behavior** (`apps/web/lib/sanitization/`; the key list is `keys.ts`):

- Keys that contain `passw`, `token`, `secret`, `_key`, `phone`, `address`, `cookie` and similar: value replaced with `[REDACTED]`
- Keys that contain `email`: masked as `jua***@example.com`; fully redacted with `LOG_STRICT_PII=true` (HIPAA/PCI)
- Emails and JWTs inside free text, including the log message: replaced with `[REDACTED]`
- The query and the fragment of a URL inside a log message, or inside an error's message or stack sent to PostHog: replaced with the redaction token, line numbers kept. The value of `code`, `token`, `token_hash`, `access_token` or `refresh_token` after `?`, `&` or `#` goes too, even without a path before it. Strings in the context are not covered: do not put a full URL there
- Session replay does not go through that filter, so it is masked where it is recorded: every text, input, `aria-label`, `alt` and `title` is hidden, the query of each link and request is removed, and network bodies and headers are never recorded. A photo still shows: put `ph-no-capture` on an image that must not
- Every other event the browser sends to PostHog, autocapture included: the query and the fragment of each URL, and any email or JWT (`scrubEvent`, passed as `before_send`). Autocapture says which element was clicked by its tag and position only: its text and attributes are never sent, because they can name a person. To count one button, send a named event. Known gap: the feature flag request does not go through `before_send`, so it only masks the parameters listed in `PERSONAL_QUERY_PARAMETERS`
- `logAudit` keeps the full email only with `unsafeAuditFullEmail` (ADR-0122)
- Never redacted: `idempotency_key`, `request_id`, `trace_id`
- One scrubber cleans both destinations with a policy each: the database keeps UUIDs, short IDs and IP addresses (`ip`), PostHog does not
- Objects and arrays are walked to depth 16, cycle-safe; JSON inside strings is parsed and scrubbed too
- Edge Functions do not have this sanitizer. Their `logger` (`supabase/functions/_shared/logger.ts`) replaces email addresses with `[REDACTED]` and nothing else, and `trackError` stores the same scrubbed text, so never pass either a token or a link. With `NEXT_PUBLIC_POSTHOG_KEY` in the function secrets, `trackError` also alerts PostHog, with the message and without the context

Tests at `apps/web/tests/unit/logging/sanitizer.test.ts` are mandatory (P1 priority).

**Enforcement note:** Sanitization is the only deterministic guard. Presence of `logError()` is enforced by convention; no AST-level presence guard exists. Reviewers enforce it during code review.

---

## 5. Errors: one code, one text

`packages/db/src/errors.ts` (`@repo/db/errors`) is the only place that turns a failure into something a person reads. One stable code per failure, one text per code (`ERROR_TEXT`). Never branch on the text of a message, and never write an error text in a hook or a component.

| Where                      | Use                                                                 | What it does                                                                                  |
| -------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Hook or storage call       | `throw toAppError(error)`                                           | Provider code to our code; the original stays in `cause`                                      |
| Server Action              | `withAction`, or `failAction(source, error)` outside it             | Logs the detail and returns `{ code, reference? }`, never a text                              |
| Hook over an action        | `unwrapAction(await action(...))` (`apps/web/lib/actions/types.ts`) | Throws the `AppError` of a refused action                                                     |
| Client `catch`             | `errorText(reportFailure(source, error))`                           | Reports once and gives the text to show. If the hook already reports, only `errorText(error)` |
| Failure kept from the user | `reportHiddenFailure(source, error)`                                | Reports also the codes that `reportFailure` skips because the person fixes them alone         |

`reportFailure` and `failAction` live in `apps/web/lib/errors/`.

- **Unknown failure:** the code is `unexpected`, the text is generic, and it carries a short reference. A failure on the server has it in `system_logs`: `select * from system_logs where context->>'reference' = 'AB12CD34'`. A failure in the browser has it in PostHog, as the `reference` property; without PostHog it leaves no record, because no endpoint takes error reports from a browser
- **Uncaught error on the server** (a Server Component, a Route Handler): `onRequestError` in `apps/web/instrumentation.ts` logs it in `system_logs`, within the limit for each visitor below, with Next's digest as the `reference`, which is the one the error screen shows, and alerts PostHog. A page that must throw a known failure throws `failPage(source, error)`, which logs it first, so `onRequestError` skips it. An error that happens in the browser goes to PostHog only
- **One issue for each message:** `logError` creates the error it sends, so every alert has the same stack. It sends the source and the message as `$exception_fingerprint`, or PostHog would group all of them in one issue and notify only the first. An uncaught error sends its route, its name and the function that crashed instead, because a visitor can choose the message. One fingerprint alerts at most ten times a minute in each server instance
- **One visitor cannot fill the log:** an error that a visitor can cause at will goes through `logVisitorError` (`apps/web/lib/logging/log-visitor-error.ts`). It keeps at most 20 a minute for each source and IP address in each server instance, and drops the rest with their alerts. Uncaught errors, lost consents, incomplete email links, failed provider links and visits to the decoy path use it. An email link is redeemed in the browser, so one that Supabase refuses leaves no record in `system_logs`. `logError` has no such limit
- **One alert for each error:** `failAction` and `onRequestError` alert PostHog when the failure is `unexpected` or `unavailable`, and the browser does not repeat it. A failure with another code is only logged on the server, and the browser reports it unless the person can fix it
- **Generic text** for account existence, permissions and internal failures. **Specific text** for what the person can fix
- **New failure:** add the code to `ERROR_TEXT` and, if a provider sends it, one line to `PROVIDER_CODES`. An Edge Function keeps its own envelope codes; map them there too
- Where the text goes: `frontend-ui.md` section 8

### HTTP status decision guide

| Status     | When                              |
| ---------- | --------------------------------- |
| 200 + null | Optional lookup, no data found    |
| 200 + []   | List/search, zero results         |
| 400        | Validation failure                |
| 401        | Not authenticated                 |
| 403        | Authenticated, not authorized     |
| 404        | Required resource by ID not found |
| 409/422    | Business rule violation           |
| 429        | Rate limit                        |
| 500        | Unexpected server error           |

**200 + null rule:** optional lookups (e.g., `GET /sessions/latest?provider=X`) return 200 + null, not 404. Clients treat 404 as an error. Document the null contract in the endpoint description.

---

## 6. What never reaches the user

- SQL errors, table names, column names, stack traces
- Which half of a login is wrong: "invalid email" and "invalid password" are one text (prevents user enumeration)
- That an email has no account. The failure is logged and the screen keeps its neutral text

Use a fixed `id` on `toast.error()` to prevent stacking from rapid events.

---

## 7. Not built

There is no health endpoint, no `health_check` RPC and no correlation id (`x-request-id`) in this repo. Do not write code that assumes them.

---

## 8. Instrumentation checklist (per feature)

- [ ] Every server `catch` that handles an error: `logError()`, with `{ alert: true }` when a person must know. Never `reportError()` as well
- [ ] Every new route: `error.tsx` boundary with `useReportBoundaryError()`, Retry and the reference. `app/global-error.tsx` covers a crash of the root layout
- [ ] No direct `posthog-js`/`posthog-node`/`@sentry/*` outside `lib/observability/`; in an Edge Function, only through `trackError`
- [ ] No PII in event properties (userId UUID only)
- [ ] Every error text comes from `errorText()`; raw errors never reach the UI
