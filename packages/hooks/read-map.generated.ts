export const READS = {
  find_my_organization: {
    tables: ["organization_members", "organizations", "profiles"],
    refetchMs: 300000,
  },
  get_admin_audit_logs: { tables: ["audit_logs", "profiles"], refetchMs: 300000 },
  get_admin_users: { tables: ["profiles"], refetchMs: 60000 },
  get_all_legal_pages: { tables: ["legal_pages", "profiles"], refetchMs: 300000 },
  get_app_invitations: { tables: ["app_invitations", "profiles"], refetchMs: 300000 },
  get_app_settings: { tables: ["app_settings", "profiles"], refetchMs: 300000 },
  get_email_template_history: {
    tables: ["email_template_versions", "profiles"],
    refetchMs: 300000,
  },
  get_email_template_version: {
    tables: ["email_template_versions", "profiles"],
    refetchMs: 300000,
  },
  get_email_templates: { tables: ["email_template_versions", "profiles"], refetchMs: 300000 },
  get_legal_page: { tables: ["legal_pages"], refetchMs: 300000 },
  get_my_invitation: {
    tables: [
      "app_invitations",
      "organization_invitations",
      "organization_members",
      "organizations",
      "profiles",
    ],
    refetchMs: 300000,
  },
  get_my_organizations: {
    tables: ["organization_members", "organizations", "profiles"],
    refetchMs: 300000,
  },
  get_my_profile: { tables: ["profiles"], refetchMs: 300000 },
  get_organization_invitations: {
    tables: ["organization_invitations", "organization_members", "organizations", "profiles"],
    refetchMs: 300000,
  },
  get_organization_members: {
    tables: ["organization_members", "organizations", "profiles"],
    refetchMs: 300000,
  },
  get_public_app_settings: { tables: ["app_settings"], refetchMs: 300000 },
} as const;
export type ReadName = keyof typeof READS;
export const GATES = [
  "check_user_consent",
  "get_my_actor_id",
  "is_admin",
  "my_memberships",
] as const;
export const WRITES = [
  "admin_update_user_profile",
  "answer_my_invitation",
  "confirm_user_file",
  "deactivate_user",
  "export_admin_users",
  "invite_to_app",
  "invite_to_organization",
  "open_my_organization",
  "reactivate_user",
  "remove_organization_member",
  "revoke_organization_invitation",
  "soft_delete_user_file",
  "touch_user_activity",
  "update_app_setting",
  "update_member_role",
  "update_my_profile",
  "update_organization_name",
  "update_user_app_role",
  "withdraw_app_invitation",
] as const;
export type WriteName = (typeof WRITES)[number];
