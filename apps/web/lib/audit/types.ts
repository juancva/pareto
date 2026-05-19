/**
 * Standardized audit action and entity type constants.
 * Import these when calling logAudit() from lib/logging for consistent action names.
 * No server-only directive: pure constants safe for client and server imports.
 */

export const AUDIT_ACTIONS = {
  // Auth events (self-service)
  LOGIN: "login",
  SIGNUP: "signup",
  LOGOUT: "logout",
  PASSWORD_RESET_REQUESTED: "password_reset_requested",
  PASSWORD_RESET_COMPLETED: "password_reset_completed",
  PASSWORD_CHANGED: "password_changed",
  PASSWORD_REAUTH_FAILED: "password_reauth_failed",
  PASSWORD_SIGNOUT_OTHERS_FAILED: "password_signout_others_failed",
  PASSWORD_UPDATE_FAILED: "password_update_failed",
  EMAIL_CHANGE_REQUESTED: "email_change_requested",
  EMAIL_REAUTH_FAILED: "email_reauth_failed",
  EMAIL_UPDATE_FAILED: "email_update_failed",
  MAGIC_LINK_REQUEST: "magic_link_request",
  // User lifecycle
  PROFILE_CREATED: "profile.created",
  PROFILE_UPDATED: "user.profile_updated",
  USER_SIGNUP: "user.signup",
  USER_DEACTIVATED: "user.deactivated",
  USER_REACTIVATED: "user.reactivated",
  USER_DELETED: "user.deleted",
  ROLE_CHANGED: "user.role_changed",
  // *_LEGACY: dotted-form variants kept for historical audit_logs rows.
  // New code should use the bare snake_case auth event keys (PASSWORD_CHANGED,
  // EMAIL_CHANGE_REQUESTED) above. These are retained so queries by action
  // string continue to match pre-2026-05-18 rows produced by the prior schema.
  USER_PASSWORD_CHANGED_LEGACY: "user.password_changed",
  USER_EMAIL_CHANGE_REQUESTED_LEGACY: "user.email_change_requested",
  USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN: "user.password_reset_email_sent_by_admin",
  USER_PASSWORD_RESET_LINK_GENERATED_BY_ADMIN: "user.password_reset_link_generated_by_admin",
  USER_EMAIL_CHANGED_BY_ADMIN: "user.email_changed_by_admin",
  // Settings
  SETTING_UPDATED: "setting.updated",
} as const;

export const ENTITY_TYPES = {
  USER: "user",
  SETTING: "setting",
  ORGANIZATION: "organization",
  AUTH: "auth",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
export type EntityType = (typeof ENTITY_TYPES)[keyof typeof ENTITY_TYPES];

/** Auth event subset (used by logAuthEvent) */
export const AUTH_EVENT_ACTIONS = [
  AUDIT_ACTIONS.LOGIN,
  AUDIT_ACTIONS.SIGNUP,
  AUDIT_ACTIONS.PASSWORD_RESET_REQUESTED,
  AUDIT_ACTIONS.PASSWORD_RESET_COMPLETED,
  AUDIT_ACTIONS.PASSWORD_CHANGED,
  AUDIT_ACTIONS.PASSWORD_REAUTH_FAILED,
  AUDIT_ACTIONS.PASSWORD_SIGNOUT_OTHERS_FAILED,
  AUDIT_ACTIONS.PASSWORD_UPDATE_FAILED,
  AUDIT_ACTIONS.EMAIL_CHANGE_REQUESTED,
  AUDIT_ACTIONS.EMAIL_REAUTH_FAILED,
  AUDIT_ACTIONS.EMAIL_UPDATE_FAILED,
  AUDIT_ACTIONS.MAGIC_LINK_REQUEST,
] as const;

export type AuthEventAction = (typeof AUTH_EVENT_ACTIONS)[number];

/** Filter dropdown options for the admin audit log table. */
export const AUDIT_ACTION_OPTIONS = [
  { value: AUDIT_ACTIONS.PROFILE_UPDATED, label: "Profile Updated" },
  { value: AUDIT_ACTIONS.PROFILE_CREATED, label: "Profile Created" },
  { value: AUDIT_ACTIONS.USER_SIGNUP, label: "User Signup" },
  { value: AUDIT_ACTIONS.USER_DEACTIVATED, label: "User Deactivated" },
  { value: AUDIT_ACTIONS.USER_REACTIVATED, label: "User Reactivated" },
  { value: AUDIT_ACTIONS.ROLE_CHANGED, label: "Role Changed" },
  { value: AUDIT_ACTIONS.SETTING_UPDATED, label: "Setting Updated" },
] as const;

export const ENTITY_TYPE_OPTIONS = [
  { value: ENTITY_TYPES.USER, label: "User" },
  { value: ENTITY_TYPES.SETTING, label: "Setting" },
  { value: ENTITY_TYPES.ORGANIZATION, label: "Organization" },
] as const;
