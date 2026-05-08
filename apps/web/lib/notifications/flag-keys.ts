/**
 * SSoT for notification flag keys (TypeScript side).
 *
 * Mirrors: update_notification_flag() RPC whitelist + app_settings seed +
 * supabase/functions/send-email/index.ts TEMPLATE_FLAG_MAP.
 *
 * Drift between these is enforced by
 * apps/web/tests/unit/settings/notification-flag-consistency.test.ts.
 *
 * No runtime dependencies (env, server-only) so it can be imported from both
 * server actions and tests.
 */
export const NOTIFICATION_FLAG_KEYS = [
  "email_welcome_enabled",
  "email_security_alert_enabled",
] as const;

export type NotificationFlagKey = (typeof NOTIFICATION_FLAG_KEYS)[number];
