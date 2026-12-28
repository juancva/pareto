export const READS = {
  get_admin_audit_logs: { tables: ["audit_logs", "profiles"], refetchMs: 300000 },
  get_admin_users: { tables: ["profiles", "user_activity"], refetchMs: 300000 },
  get_all_legal_pages: { tables: ["legal_pages", "profiles"], refetchMs: 300000 },
  get_app_settings: { tables: ["app_settings", "profiles"], refetchMs: 300000 },
  get_legal_page: { tables: ["legal_pages"], refetchMs: 300000 },
  get_my_invitation: {
    tables: ["organization_invitations", "organization_members", "organizations", "profiles"],
    refetchMs: 300000,
  },
  get_my_organizations: {
    tables: ["organization_members", "organizations", "profiles"],
    refetchMs: 300000,
  },
  get_my_profile: { tables: ["profiles"], refetchMs: 300000 },
  get_notification_flags: { tables: ["app_settings", "profiles"], refetchMs: 300000 },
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
export type GateName =
  | "check_user_consent"
  | "get_my_actor_id"
  | "is_active_user"
  | "is_admin"
  | "is_org_admin"
  | "my_memberships";
export type WriteName =
  | "admin_update_user_profile"
  | "answer_my_invitation"
  | "confirm_user_file"
  | "deactivate_user"
  | "invite_to_organization"
  | "log_storage_integration"
  | "open_my_organization"
  | "reactivate_user"
  | "remove_organization_member"
  | "revoke_organization_invitation"
  | "soft_delete_user_file"
  | "touch_user_activity"
  | "update_member_role"
  | "update_my_profile"
  | "update_notification_flag"
  | "update_organization_name"
  | "update_user_app_role"
  | "upsert_app_setting";
export type NameWithoutTables = "immutable_unaccent";
