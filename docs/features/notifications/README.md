---
TITLE: Notifications (hub)
AI_CONTEXT: Load FIRST when orienting to any notification work in this template. Index of every notification channel with implementation status and link to the deep doc.
DEPENDENCIES:
  - ../../architecture/technical-inventory/hooks.md
  - ../../qa/testing-strategy.md
TECH: [supabase, nextjs]
STATUS: not-implemented
---

# Notifications

Hub doc for the notification surface of this template. Covers in-app, email, and push channels. Each channel has its own deep doc; this file is the entry index.

## User stories

- As an **end user**, I want to see a bell icon that updates in real time when something relevant happens, so I can act on it without refreshing the page.
- As an **end user**, I want to manage my notification preferences per channel (email, push, in-app), so I receive only the alerts that matter to me.
- As an **end user**, I want to receive transactional emails (password reset, account welcome, order confirmation) even if I have opted out of marketing, so critical messages always reach me.
- As an **admin**, I want to trigger a broadcast notification to all users or a segment, so I can announce maintenance windows or product updates without a code deploy.
- As a **fork maintainer**, I want notification channels gated by env vars and gracefully silent when unconfigured, so the template runs out of the box without Resend or FCM credentials.

## Journey map: happy path

```
+----------------+    +---------------------+    +---------------------+
|  Trigger event | -> |  Notification       | -> |  Check user prefs   |
|  (DB write /   |    |  service (Edge Fn   |    |  (notifications_    |
|  API call)     |    |  or server action)  |    |  preferences table) |
+----------------+    +---------------------+    +---------------------+
                                                           |
                     +---------------------+              |  opted in?
                     |  Channel router     | <------------+
                     +---------------------+
                            |
            +---------------+---------------+
            |               |               |
            v               v               v
  +-----------+   +----------+   +----------+
  | In-app    |   | Email    |   | Push     |
  | Supabase  |   | Resend   |   | FCM /    |
  | Realtime  |   | template |   | APNS     |
  +-----------+   +----------+   +----------+
       |               |               |
       v               v               v
  Bell updates   Email inbox    Device notification
  in real time   (Resend API)   (service worker /
  via channel    delivers       mobile OS)
  subscription   message
```

Failure branches: channel disabled by user prefs -> skip silently; user opted out of channel -> route skipped, other channels still fire; delivery failure (Resend 4xx, FCM error) -> log to `system_logs`, no retry by default (add queue for critical paths).

## Status at a glance

| Channel | Status | Where it lives | Deep doc |
| ------- | ------ | -------------- | -------- |
| In-app (bell + list) | not-implemented | planned: `apps/web/components/notifications/` + `notifications` table | [`in-app/`](./in-app/) |
| Email (transactional) | not-implemented | planned: Resend via Edge Function + template system | [`email-notifications/`](./email-notifications/) |
| Push (web + mobile) | not-implemented | planned: service worker (web) + FCM/APNS (mobile) | [`push/`](./push/) |
| Preferences (per-user) | not-implemented | planned: `notification_preferences` table + account settings tab | [`preferences/`](./preferences/) |

## Tests

- Tier definitions, commands, and gap list: [`../../qa/testing-strategy.md`](../../qa/testing-strategy.md).
- Expected P0 coverage: delivery of critical transactional emails (password reset). Failing P0 blocks deploy.
- Expected P1 coverage: preference reads, in-app unread count RPC, channel routing logic.
- Gap: push delivery and real-time in-app have no automated test path yet; these require service worker or native device harness.

## When to use which deep doc

- Building the bell icon or notification list -> [`in-app/`](./in-app/)
- Adding or editing an email template -> [`email-notifications/`](./email-notifications/)
- Setting up web push or FCM/APNS -> [`push/`](./push/)
- Per-user opt-in/opt-out UI or table schema -> [`preferences/`](./preferences/)
