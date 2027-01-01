const AUDIT_ACTION_LABELS = {
  "user.logged_in": "Logged in",
  "user.signed_up": "Signed up",
  "user.logged_out": "Logged out",
  "user.password_changed": "Password changed",
  "user.password_paused": "Password paused",
  "user.email_change_requested": "Email change requested",
  "user.email_changed": "Email changed",
  "user.profile_updated": "Profile updated",
  "user.deactivated": "User deactivated",
  "user.reactivated": "User reactivated",
  "user.role_changed": "App role changed",
  "user.list_exported": "Users exported",
  "organization.created": "Organization created",
  "organization.renamed": "Organization renamed",
  "organization.member_role_changed": "Organization role changed",
  "organization.member_removed": "Member removed",
  "organization.member_left": "Member left",
  "organization.member_joined": "Member joined",
  "organization.invitation_created": "Invitation created",
  "organization.invitation_revoked": "Invitation revoked",
  "organization.invitation_declined": "Invitation declined",
  "app_invitation.created": "App invitation created",
  "app_invitation.accepted": "App invitation accepted",
  "app_invitation.declined": "App invitation declined",
  "app_invitation.withdrawn": "App invitation withdrawn",
  "user.password_reset_email_sent_by_admin": "Password reset email sent by admin",
  "user.email_change_requested_by_admin": "Email change requested by admin",
  "user.email_changed_by_admin": "Email changed by admin",
  "setting.updated": "Setting updated",
  "legal_page.updated": "Legal page updated",
  "email_template.saved": "Email saved",
  "access.refused": "Access refused",
} satisfies Record<`${AuditEntityType | "access"}.${string}`, string>;

export type AuditAction = keyof typeof AUDIT_ACTION_LABELS;

export const AUDIT_ACTION_OPTIONS = Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_OPTIONS.find(({ value }) => value === action)?.label ?? action;
}

const ENTITY_TYPE_LABELS = {
  user: "User",
  setting: "Setting",
  legal_page: "Legal page",
  email_template: "Email",
  organization: "Organization",
  app_invitation: "App invitation",
};

export type AuditEntityType = keyof typeof ENTITY_TYPE_LABELS;

export const ENTITY_TYPE_OPTIONS = Object.entries(ENTITY_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export function entityTypeLabel(entityType: string): string {
  return ENTITY_TYPE_OPTIONS.find(({ value }) => value === entityType)?.label ?? entityType;
}
