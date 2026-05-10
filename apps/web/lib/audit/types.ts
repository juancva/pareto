/**
 * Standardized audit action and entity type constants.
 * Import these when calling logAudit() from lib/logging for consistent action names.
 * No server-only directive: pure constants safe for client and server imports.
 */

export const AUDIT_ACTIONS = {
  PROFILE_CREATED: "profile.created",
  PROFILE_UPDATED: "user.profile_updated",
  USER_SIGNUP: "user.signup",
  USER_DEACTIVATED: "user.deactivated",
  USER_REACTIVATED: "user.reactivated",
  USER_DELETED: "user.deleted",
  ROLE_CHANGED: "user.role_changed",
  SETTING_UPDATED: "setting.updated",
  PASSWORD_CHANGED: "user.password_changed",
  EMAIL_CHANGE_REQUESTED: "user.email_change_requested",
  USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN: "user.password_reset_email_sent_by_admin",
  USER_PASSWORD_RESET_LINK_GENERATED_BY_ADMIN: "user.password_reset_link_generated_by_admin",
  USER_EMAIL_CHANGE_EMAIL_SENT_BY_ADMIN: "user.email_change_email_sent_by_admin",
} as const;

export const ENTITY_TYPES = {
  USER: "user",
  SETTING: "setting",
  ORGANIZATION: "organization",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
export type EntityType = (typeof ENTITY_TYPES)[keyof typeof ENTITY_TYPES];
