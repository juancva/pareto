export const AUDIT_ACTIONS = {
  LOGIN: "login",
  SIGNUP: "signup",
  LOGOUT: "logout",
  PASSWORD_CHANGED: "password_changed",
  PASSWORD_REAUTH_FAILED: "password_reauth_failed",
  PASSWORD_SIGNOUT_OTHERS_FAILED: "password_signout_others_failed",
  PASSWORD_UPDATE_FAILED: "password_update_failed",
  EMAIL_CHANGE_REQUESTED: "email_change_requested",
  EMAIL_CHANGED: "email_changed",
  EMAIL_REAUTH_FAILED: "email_reauth_failed",
  EMAIL_UPDATE_FAILED: "email_update_failed",
  PROFILE_UPDATED: "user.profile_updated",
  USER_DEACTIVATED: "user.deactivated",
  USER_REACTIVATED: "user.reactivated",
  ROLE_CHANGED: "user.role_changed",
  USER_PASSWORD_CHANGED_LEGACY: "user.password_changed",
  USER_EMAIL_CHANGE_REQUESTED_LEGACY: "user.email_change_requested",
  USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN: "user.password_reset_email_sent_by_admin",
  USER_PASSWORD_RESET_LINK_GENERATED_BY_ADMIN: "user.password_reset_link_generated_by_admin",
  USER_EMAIL_CHANGED_BY_ADMIN: "user.email_changed_by_admin",
  SETTING_UPDATED: "setting.updated",
  ACCESS_REFUSED: "access.refused",
} as const;

export const ENTITY_TYPES = {
  USER: "user",
  SETTING: "setting",
  ORGANIZATION: "organization",
  AUTH: "auth",
} as const;

export const AUTH_EVENT_ACTIONS = [
  AUDIT_ACTIONS.SIGNUP,
  AUDIT_ACTIONS.PASSWORD_REAUTH_FAILED,
  AUDIT_ACTIONS.PASSWORD_SIGNOUT_OTHERS_FAILED,
  AUDIT_ACTIONS.PASSWORD_UPDATE_FAILED,
  AUDIT_ACTIONS.EMAIL_CHANGE_REQUESTED,
  AUDIT_ACTIONS.EMAIL_REAUTH_FAILED,
  AUDIT_ACTIONS.EMAIL_UPDATE_FAILED,
] as const;

export type AuthEventAction = (typeof AUTH_EVENT_ACTIONS)[number];

export const AUDIT_ACTION_OPTIONS = [
  { value: AUDIT_ACTIONS.LOGIN, label: "Login" },
  { value: AUDIT_ACTIONS.SIGNUP, label: "Signup" },
  { value: AUDIT_ACTIONS.LOGOUT, label: "Logout" },
  { value: AUDIT_ACTIONS.PASSWORD_CHANGED, label: "Password Changed" },
  { value: AUDIT_ACTIONS.PASSWORD_REAUTH_FAILED, label: "Password Reauth Failed" },
  { value: AUDIT_ACTIONS.PASSWORD_SIGNOUT_OTHERS_FAILED, label: "Password Signout Others Failed" },
  { value: AUDIT_ACTIONS.PASSWORD_UPDATE_FAILED, label: "Password Update Failed" },
  { value: AUDIT_ACTIONS.EMAIL_CHANGE_REQUESTED, label: "Email Change Requested" },
  { value: AUDIT_ACTIONS.EMAIL_CHANGED, label: "Email Changed" },
  { value: AUDIT_ACTIONS.EMAIL_REAUTH_FAILED, label: "Email Reauth Failed" },
  { value: AUDIT_ACTIONS.EMAIL_UPDATE_FAILED, label: "Email Update Failed" },
  { value: AUDIT_ACTIONS.PROFILE_UPDATED, label: "Profile Updated" },
  { value: AUDIT_ACTIONS.USER_DEACTIVATED, label: "User Deactivated" },
  { value: AUDIT_ACTIONS.USER_REACTIVATED, label: "User Reactivated" },
  { value: AUDIT_ACTIONS.ROLE_CHANGED, label: "Role Changed" },
  {
    value: AUDIT_ACTIONS.USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN,
    label: "Admin: Password Reset Email Sent",
  },
  {
    value: AUDIT_ACTIONS.USER_PASSWORD_RESET_LINK_GENERATED_BY_ADMIN,
    label: "Admin: Password Reset Link Generated",
  },
  { value: AUDIT_ACTIONS.USER_EMAIL_CHANGED_BY_ADMIN, label: "Admin: Email Changed" },
  { value: AUDIT_ACTIONS.SETTING_UPDATED, label: "Setting Updated" },
  { value: AUDIT_ACTIONS.ACCESS_REFUSED, label: "Access Refused" },
] as const;

export const ENTITY_TYPE_OPTIONS = [
  { value: ENTITY_TYPES.USER, label: "User" },
  { value: ENTITY_TYPES.SETTING, label: "Setting" },
  { value: ENTITY_TYPES.ORGANIZATION, label: "Organization" },
  { value: ENTITY_TYPES.AUTH, label: "Auth" },
] as const;
