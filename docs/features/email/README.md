---
TITLE: Email (hub)
AI_CONTEXT: Load FIRST when orienting to any email work in this template. Index of transactional, marketing, and template flows with implementation status and links to deep docs.
DEPENDENCIES:
  - ../../infrastructure/email-provider/README.md
TECH:
  - resend
  - nextjs
STATUS: not-implemented (scaffold only)
---

# Email

Hub doc for the email surface of this template. Covers transactional sends, marketing campaigns, and the React Email template system. Each domain has its own deep doc; this file is the entry index.

## User stories

- As an **end user**, I want to receive a welcome email right after sign-up, so I know my account was created and I have a reference for getting started.
- As an **end user**, I want to receive a password-reset email with a secure link, so I can regain access to my account without contacting support.
- As an **end user**, I want to unsubscribe from marketing emails with a single click, so I stop receiving newsletters without needing to log in.
- As a **fork maintainer**, I want to configure Resend via env vars (API key + sending domain), so the email system works out of the box once credentials are added without touching code.
- As an **admin**, I want to send a broadcast campaign to a filtered subscriber list, so I can communicate product updates to the right audience.
- As a **developer extending this template**, I want to create a new transactional email by adding a React Email component and a send helper, so the workflow is consistent and testable without touching provider config.

## Journey map: transactional send (happy path)

```
+----------------+    +-------------------+    +------------------+    +-------------------+
|  Trigger event | -> |  send helper      | -> |  React Email     | -> |  Resend API       |
|  (e.g. signup) |    |  (lib/email/)     |    |  render()        |    |  emails.send()    |
+----------------+    +-------------------+    +------------------+    +-------------------+
                                                                                |
                                                                                v
+-------------------+    +-------------------+    +--------------------------+
|  system_logs      | <- |  webhook callback | <- |  delivery / bounce event |
|  logIntegration() |    |  /api/email/hook  |    |  from Resend             |
+-------------------+    +-------------------+    +--------------------------+
```

Failure branches: Resend API error -> catch + `logError()`, no retry by default (idempotency key prevents duplicate sends on retry); invalid recipient -> logged as bounce via webhook; render error in React Email component -> caught before send, logged.

## Status at a glance

| Area | Status | Deep doc |
| ---- | ------ | -------- |
| Transactional (welcome, password-reset, confirmation) | scaffold only | [`transactional/`](./transactional/) |
| Marketing (campaigns, lists) | scaffold only | [`marketing/`](./marketing/) |
| Unsubscribe flow | scaffold only | [`marketing/unsubscribe.md`](./marketing/unsubscribe.md) |
| React Email templates + layouts | scaffold only | [`templates/`](./templates/) |
| Provider config (Resend) | scaffold only | [`../../infrastructure/email-provider/README.md`](../../infrastructure/email-provider/README.md) |

## Tests

- Transactional send helpers should have unit tests covering render output and Resend call arguments.
- Webhook handler (`/api/email/hook`) should have an integration test verifying signature validation and log writes.
- Marketing unsubscribe endpoint requires an E2E test covering the one-click flow and the `system_logs` entry.
- Tier definitions, commands, and gap list: [`../../qa/testing-strategy.md`](../../qa/testing-strategy.md).
