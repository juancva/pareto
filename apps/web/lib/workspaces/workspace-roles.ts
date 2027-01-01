import { WORKSPACE_ROLES, type WorkspaceRole } from "@repo/types/auth";

export const WORKSPACE_ROLE_LABEL: Record<WorkspaceRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

export const WORKSPACE_ROLE_DESCRIPTION: Record<WorkspaceRole, string> = {
  owner: "Everything, including other owners.",
  admin: "Renames the workspace and manages members and admins.",
  member: "Sees the workspace and its people.",
};

const ROLES_MANAGED_BY: Record<WorkspaceRole, readonly WorkspaceRole[]> = {
  owner: WORKSPACE_ROLES,
  admin: ["admin", "member"],
  member: [],
};

export const rolesManagedBy = (role: WorkspaceRole) => ROLES_MANAGED_BY[role];

export const managesWorkspace = (role: WorkspaceRole) => rolesManagedBy(role).length > 0;
