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
  SESSION_REVOKED: "user.session_revoked",
} as const;

export const ENTITY_TYPES = {
  USER: "user",
  SETTING: "setting",
  ORGANIZATION: "organization",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
export type EntityType = (typeof ENTITY_TYPES)[keyof typeof ENTITY_TYPES];
