/**
 * SSoT for notification flag keys (TypeScript side). Lives here so both Server
 * Actions and client hooks can import it without crossing the server/client line.
 *
 * Mirrors the update_notification_flag() RPC whitelist + app_settings seed; drift
 * is caught by apps/web/tests/unit/settings/notification-flag-consistency.test.ts.
 */
export const NOTIFICATION_FLAG_KEYS = ["email_welcome_enabled"] as const;

export type NotificationFlagKey = (typeof NOTIFICATION_FLAG_KEYS)[number];
