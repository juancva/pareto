import { ORG_ROLES, type OrgRole } from "@repo/types/auth";

export const ORG_ROLE_LABEL: Record<OrgRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

export const ORG_ROLE_DESCRIPTION: Record<OrgRole, string> = {
  owner: "Everything, including other owners.",
  admin: "Renames the organization and manages members and admins.",
  member: "Sees the organization and its people.",
};

const ROLES_MANAGED_BY: Record<OrgRole, readonly OrgRole[]> = {
  owner: ORG_ROLES,
  admin: ["admin", "member"],
  member: [],
};

export const rolesManagedBy = (role: OrgRole) => ROLES_MANAGED_BY[role];

export const managesOrganization = (role: OrgRole) => rolesManagedBy(role).length > 0;
