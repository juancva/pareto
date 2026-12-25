export const AUDIT_ACTIONS = {
  LOGIN: "login",
  SIGNUP: "signup",
  LOGOUT: "logout",
  PASSWORD_CHANGED: "password_changed",
  EMAIL_CHANGE_REQUESTED: "email_change_requested",
  EMAIL_CHANGED: "email_changed",
  PROFILE_UPDATED: "user.profile_updated",
  USER_DEACTIVATED: "user.deactivated",
  USER_REACTIVATED: "user.reactivated",
  APP_ROLE_CHANGED: "user.role_changed",
  ORG_ROLE_CHANGED: "organization.member_role_changed",
  ORG_MEMBER_REMOVED: "organization.member_removed",
  ORG_MEMBER_LEFT: "organization.member_left",
  ORG_MEMBER_JOINED: "organization.member_joined",
  ORG_INVITATION_CREATED: "organization.invitation_created",
  ORG_INVITATION_REVOKED: "organization.invitation_revoked",
  ORG_INVITATION_DECLINED: "organization.invitation_declined",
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

export const AUDIT_ACTION_OPTIONS = [
  { value: AUDIT_ACTIONS.LOGIN, label: "Login" },
  { value: AUDIT_ACTIONS.SIGNUP, label: "Signup" },
  { value: AUDIT_ACTIONS.LOGOUT, label: "Logout" },
  { value: AUDIT_ACTIONS.PASSWORD_CHANGED, label: "Password Changed" },
  { value: AUDIT_ACTIONS.EMAIL_CHANGE_REQUESTED, label: "Email Change Requested" },
  { value: AUDIT_ACTIONS.EMAIL_CHANGED, label: "Email Changed" },
  { value: AUDIT_ACTIONS.PROFILE_UPDATED, label: "Profile Updated" },
  { value: AUDIT_ACTIONS.USER_DEACTIVATED, label: "User Deactivated" },
  { value: AUDIT_ACTIONS.USER_REACTIVATED, label: "User Reactivated" },
  { value: AUDIT_ACTIONS.APP_ROLE_CHANGED, label: "App Role Changed" },
  { value: AUDIT_ACTIONS.ORG_ROLE_CHANGED, label: "Org Role Changed" },
  { value: AUDIT_ACTIONS.ORG_MEMBER_REMOVED, label: "Organization: Member Removed" },
  { value: AUDIT_ACTIONS.ORG_MEMBER_LEFT, label: "Organization: Member Left" },
  { value: AUDIT_ACTIONS.ORG_MEMBER_JOINED, label: "Organization: Member Joined" },
  { value: AUDIT_ACTIONS.ORG_INVITATION_CREATED, label: "Organization: Invitation Created" },
  { value: AUDIT_ACTIONS.ORG_INVITATION_REVOKED, label: "Organization: Invitation Revoked" },
  { value: AUDIT_ACTIONS.ORG_INVITATION_DECLINED, label: "Organization: Invitation Declined" },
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
