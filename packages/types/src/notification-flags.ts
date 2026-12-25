export const NOTIFICATION_FLAG_KEYS = ["email_welcome_enabled"] as const;

export type NotificationFlagKey = (typeof NOTIFICATION_FLAG_KEYS)[number];
