# Phase 2: Email + Notifications QA Plan

**Date:** 2026-03-29
**Scope:** Email Edge Function, notification RPCs, realtime subscriptions, security
**Prerequisites:** `pnpm dev:start` running, Supabase Studio at `127.0.0.1:54323`, Inbucket at `127.0.0.1:54324`

> The notification bell component exists but is NOT wired into the app layout yet.
> UI testing of the bell is out of scope. This plan covers RPCs via SQL, Edge Function via curl, and unit tests.

---

## 1. Email Infrastructure

### 1a. Edge Function: Dev Fallback (no RESEND_API_KEY)

| #   | Step                                                                                                                                                 | Expected Result                                                                             | Pass/Fail |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------- |
| 1.1 | Confirm `RESEND_API_KEY` is NOT set in `.env.local` or Supabase secrets                                                                              | Env var absent or empty                                                                     |           |
| 1.2 | Sign in at `localhost:3000/login` with a test user, open DevTools Network tab                                                                        | Authenticated session established                                                           |           |
| 1.3 | Get a valid JWT: in Supabase Studio SQL Editor run `SELECT auth.jwt()` while impersonating the user, OR extract from the session cookie              | JWT string obtained                                                                         |           |
| 1.4 | Send email via curl (replace `<JWT>` and `<USER_EMAIL>`):                                                                                            |                                                                                             |           |
|     | ```bash                                                                                                                                              |                                                                                             |           |
|     | curl -X POST http://127.0.0.1:54321/functions/v1/send-email \                                                                                        |                                                                                             |           |
|     | -H "Authorization: Bearer <JWT>" \                                                                                                                   |                                                                                             |           |
|     | -H "Content-Type: application/json" \                                                                                                                |                                                                                             |           |
|     | -d '{"template":"welcome","to":"<USER_EMAIL>","props":{"appName":"Blueprint","userName":"Tester","dashboardUrl":"http://localhost:3000/protected"}}' |                                                                                             |           |
|     | ```                                                                                                                                                  |                                                                                             |           |
|     |                                                                                                                                                      | Response: `200`, `data.id` starts with `dev_` (dev fallback mode)                           |           |
| 1.5 | Check Supabase Edge Function logs (`supabase functions logs send-email`)                                                                             | Log line: `[email] Dev fallback (no RESEND_API_KEY)` with correct to/subject                |           |
| 1.6 | Check `email_logs` table in Studio: Table Editor or SQL `SELECT * FROM email_logs ORDER BY created_at DESC LIMIT 1`                                  | Row exists with `status = 'sent'`, `template = 'welcome'`, `provider_id` starts with `dev_` |           |

### 1b. Edge Function: Template Rendering

| #   | Step                                                                                                                                                             | Expected Result                                             | Pass/Fail |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | --------- |
| 1.7 | Send `welcome` template (step 1.4 above)                                                                                                                         | 200 OK, subject contains "Welcome to Blueprint"             |           |
| 1.8 | Send `password-reset` template:                                                                                                                                  |                                                             |           |
|     | ```bash                                                                                                                                                          |                                                             |           |
|     | curl -X POST http://127.0.0.1:54321/functions/v1/send-email \                                                                                                    |                                                             |           |
|     | -H "Authorization: Bearer <JWT>" \                                                                                                                               |                                                             |           |
|     | -H "Content-Type: application/json" \                                                                                                                            |                                                             |           |
|     | -d '{"template":"password-reset","to":"<USER_EMAIL>","props":{"appName":"Blueprint","resetUrl":"http://localhost:3000/update-password","expiresInMinutes":30}}'  |                                                             |           |
|     | ```                                                                                                                                                              |                                                             |           |
|     |                                                                                                                                                                  | 200 OK, `email_logs` row with `template = 'password-reset'` |           |
| 1.9 | Send `email-change` template:                                                                                                                                    |                                                             |           |
|     | ```bash                                                                                                                                                          |                                                             |           |
|     | curl -X POST http://127.0.0.1:54321/functions/v1/send-email \                                                                                                    |                                                             |           |
|     | -H "Authorization: Bearer <JWT>" \                                                                                                                               |                                                             |           |
|     | -H "Content-Type: application/json" \                                                                                                                            |                                                             |           |
|     | -d '{"template":"email-change","to":"<USER_EMAIL>","props":{"appName":"Blueprint","confirmUrl":"http://localhost:3000/confirm","newEmail":"newemail@test.com"}}' |                                                             |           |
|     | ```                                                                                                                                                              |                                                             |           |
|     |                                                                                                                                                                  | 200 OK, `email_logs` row with `template = 'email-change'`   |           |

### 1c. Edge Function: Validation Errors

| #    | Step                                                                        | Expected Result                                              | Pass/Fail |
| ---- | --------------------------------------------------------------------------- | ------------------------------------------------------------ | --------- |
| 1.10 | Send with unknown template `{"template":"nonexistent","to":"<USER_EMAIL>"}` | 400, error code `VAL_003`, message lists available templates |           |
| 1.11 | Send with missing `to` field `{"template":"welcome"}`                       | 400, error code `VAL_002`                                    |           |
| 1.12 | Send with invalid email `{"template":"welcome","to":"not-an-email"}`        | 400, error code `VAL_004`                                    |           |
| 1.13 | Send with invalid JSON body (raw text "hello")                              | 400, error code `VAL_001`                                    |           |
| 1.14 | Send with GET method instead of POST                                        | 405, error code `VAL_001`, "Method not allowed"              |           |
| 1.15 | Send OPTIONS request (CORS preflight)                                       | 200, CORS headers present (`Access-Control-Allow-Origin`)    |           |

---

## 2. Notification RPCs (via Supabase Studio SQL)

### 2a. create_notification (service_role only)

| #   | Step                                                                                            | Expected Result                                                  | Pass/Fail |
| --- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------- |
| 2.1 | In Studio SQL Editor (runs as service_role), get a user ID: `SELECT id FROM auth.users LIMIT 1` | UUID obtained                                                    |           |
| 2.2 | Create a notification:                                                                          |                                                                  |           |
|     | ```sql                                                                                          |                                                                  |           |
|     | SELECT create_notification(                                                                     |                                                                  |           |
|     | '<USER_UUID>'::uuid,                                                                            |                                                                  |           |
|     | 'Test notification',                                                                            |                                                                  |           |
|     | 'This is the body text',                                                                        |                                                                  |           |
|     | 'info',                                                                                         |                                                                  |           |
|     | '{"source": "qa-test"}'::jsonb,                                                                 |                                                                  |           |
|     | NULL                                                                                            |                                                                  |           |
|     | );                                                                                              |                                                                  |           |
|     | ```                                                                                             |                                                                  |           |
|     |                                                                                                 | Returns void (no error)                                          |           |
| 2.3 | Verify row: `SELECT * FROM notifications ORDER BY created_at DESC LIMIT 1`                      | Row with title "Test notification", type "info", is_read = false |           |
| 2.4 | Create one of each type (success, warning, error, system)                                       | All succeed, 5 total notifications for the user                  |           |
| 2.5 | Try invalid type: `SELECT create_notification('<UUID>'::uuid, 'Bad type', NULL, 'invalid')`     | Error: violates check constraint `notifications_type_check`      |           |

### 2b. get_my_notifications (authenticated user)

| #   | Step                                                                                                             | Expected Result                                                                          | Pass/Fail |
| --- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------- |
| 2.6 | From an authenticated client (or via RPC in app): `SELECT * FROM get_my_notifications(1, 10)`                    | Returns array of notification objects for the logged-in user, ordered by created_at DESC |           |
| 2.7 | Verify pagination: create 15 notifications, call with `p_page=1, p_page_size=10` then `p_page=2, p_page_size=10` | Page 1: 10 items. Page 2: 5 items                                                        |           |

### 2c. get_unread_notification_count (authenticated user)

| #   | Step                                                                | Expected Result                                                                     | Pass/Fail |
| --- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------- |
| 2.8 | Call `SELECT get_unread_notification_count()` as authenticated user | Returns integer matching count of notifications where is_read = false for that user |           |

### 2d. mark_notification_read

| #    | Step                                                                                | Expected Result                         | Pass/Fail |
| ---- | ----------------------------------------------------------------------------------- | --------------------------------------- | --------- |
| 2.9  | Get a notification ID: `SELECT id FROM notifications WHERE is_read = false LIMIT 1` | ID obtained                             |           |
| 2.10 | Call `SELECT mark_notification_read(<ID>)`                                          | Returns void (no error)                 |           |
| 2.11 | Verify: `SELECT is_read, read_at FROM notifications WHERE id = <ID>`                | `is_read = true`, `read_at` is not null |           |
| 2.12 | Call again on same ID (idempotent)                                                  | No error, values unchanged              |           |

### 2e. mark_all_notifications_read

| #    | Step                                                                                      | Expected Result               | Pass/Fail |
| ---- | ----------------------------------------------------------------------------------------- | ----------------------------- | --------- |
| 2.13 | Create 3 unread notifications for the user                                                | 3 rows with `is_read = false` |           |
| 2.14 | Call `SELECT mark_all_notifications_read()` as that user                                  | Returns void                  |           |
| 2.15 | Verify: `SELECT count(*) FROM notifications WHERE user_id = '<UUID>' AND is_read = false` | Count = 0                     |           |

---

## 3. Realtime

### 3a. App Settings Broadcast

| #   | Step                                                                                                             | Expected Result                                                                                         | Pass/Fail |
| --- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------- |
| 3.1 | Open `localhost:3000/protected` (authenticated) and open DevTools Console                                        | Page loads, no errors                                                                                   |           |
| 3.2 | Confirm `useRealtimeAppSettings` hook subscribes to channel `app-settings-updates`                               | In DevTools Network WS tab: WebSocket connection to Supabase Realtime, channel subscription visible     |           |
| 3.3 | In Studio SQL Editor, update an app setting: `UPDATE app_settings SET value = 'changed' WHERE key = '<any_key>'` | The trigger `broadcast_app_settings_change` fires                                                       |           |
| 3.4 | Observe the app (no page refresh)                                                                                | React Query cache invalidates `appSettingsKeys.all`, component re-renders with new value (if displayed) |           |

### 3b. Notification Realtime (postgres_changes)

| #   | Step                                                                                                        | Expected Result                                                                                                                                                                          | Pass/Fail |
| --- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 3.5 | Verify the notification hooks set up a Realtime channel for `postgres_changes` on the `notifications` table | In test code (`notifications.test.ts`): `channel().on().subscribe()` mock confirms subscription setup                                                                                    |           |
| 3.6 | In Studio SQL Editor, insert a notification for the logged-in user:                                         |                                                                                                                                                                                          |           |
|     | ```sql                                                                                                      |                                                                                                                                                                                          |           |
|     | INSERT INTO notifications (user_id, title, type)                                                            |                                                                                                                                                                                          |           |
|     | VALUES ('<USER_UUID>', 'Realtime test', 'info');                                                            |                                                                                                                                                                                          |           |
|     | ```                                                                                                         |                                                                                                                                                                                          |           |
|     |                                                                                                             | If the bell were mounted: unread count increments without page refresh. Since bell is not mounted, verify via unit tests (Category 5) that the hook invalidates queries on channel event |           |

---

## 4. Security

### 4a. Auth Restrictions

| #   | Step                                                                                                              | Expected Result                                                    | Pass/Fail |
| --- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------- |
| 4.1 | Call send-email with NO Authorization header                                                                      | 401, error code `AUTH_001`, "Missing authorization header"         |           |
| 4.2 | Call send-email with an expired/invalid JWT: `Authorization: Bearer invalid.jwt.token`                            | 401, error code `AUTH_001`, "Invalid or expired token"             |           |
| 4.3 | Call send-email with valid JWT but `to` set to a DIFFERENT email (not the authed user's)                          | 403, error code `AUTHZ_001`, "Cannot send emails to other users"   |           |
| 4.4 | Verify `create_notification` RPC is NOT callable by authenticated role: connect as authenticated user and call it | Error: permission denied for function `create_notification`        |           |
| 4.5 | Verify `create_notification` RPC is NOT callable by anon role                                                     | Error: permission denied                                           |           |
| 4.6 | Verify notification RLS: user A cannot see user B's notifications via `get_my_notifications`                      | Returns only user A's notifications (0 results if user A has none) |           |

### 4b. XSS Prevention

| #   | Step                                                                               | Expected Result                                                                          | Pass/Fail |
| --- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------- |
| 4.7 | Send welcome template with XSS in props: `{"appName":"<script>alert(1)</script>"}` | Response 200, but check `email_logs.subject`: script tags are escaped (`&lt;script&gt;`) |           |
| 4.8 | Send password-reset with `resetUrl` set to `javascript:alert(1)`                   | URL sanitized to `#` in rendered HTML (safeUrl rejects non-http/https protocols)         |           |

### 4c. CORS

| #    | Step                                                                      | Expected Result                                   | Pass/Fail |
| ---- | ------------------------------------------------------------------------- | ------------------------------------------------- | --------- |
| 4.9  | Send OPTIONS preflight to send-email with `Origin: http://localhost:3000` | 200, `Access-Control-Allow-Origin` header present |           |
| 4.10 | Verify CORS headers are present on POST responses                         | `Access-Control-Allow-Origin` in response headers |           |

---

## 5. Unit Tests

| #   | Step                                                                                     | Expected Result                                                                     | Pass/Fail |
| --- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------- |
| 5.1 | Run notification tests: `pnpm vitest run tests/unit/notifications/notifications.test.ts` | All tests pass (query keys, useNotifications, useUnreadCount, useMarkRead)          |           |
| 5.2 | Run all unit tests: `pnpm vitest run`                                                    | All tests pass, 0 failures                                                          |           |
| 5.3 | Verify query key factory: `notificationKeys.all` returns `["notifications"]`             | Covered by test "all returns a static root key array"                               |           |
| 5.4 | Verify `useNotifications` calls `get_my_notifications` RPC with correct params           | Covered by test "calls get_my_notifications RPC with p_page and p_page_size params" |           |
| 5.5 | Verify `useUnreadCount` calls `get_unread_notification_count` RPC                        | Covered by test "calls get_unread_notification_count RPC"                           |           |
| 5.6 | Verify `useMarkRead` calls `mark_notification_read` with `p_notification_id`             | Covered by test "calls mark_notification_read RPC with p_notification_id param"     |           |
| 5.7 | Verify `CACHE_TIERS.REALTIME` is 0 (staleTime for realtime-backed queries)               | Covered by test "has staleTime equal to CACHE_TIERS.REALTIME (0)"                   |           |

---

## Summary

| Category                | Total Tests | Critical                                  |
| ----------------------- | ----------- | ----------------------------------------- |
| 1. Email Infrastructure | 15          | 1.4 (send works), 1.6 (logging works)     |
| 2. Notification RPCs    | 15          | 2.2 (create), 2.10 (mark read)            |
| 3. Realtime             | 6           | 3.3 (app settings broadcast)              |
| 4. Security             | 10          | 4.1-4.3 (auth), 4.4-4.5 (RPC permissions) |
| 5. Unit Tests           | 7           | 5.1 (all pass)                            |
| **Total**               | **53**      |                                           |
