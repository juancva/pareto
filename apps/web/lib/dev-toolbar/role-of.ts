import { WORKSPACE_ROLE_LABEL } from "@/lib/workspaces/workspace-roles";
import type { TestUser } from "./test-users";

export const roleOf = ({ isAppAdmin, memberships, invitation }: TestUser) =>
  isAppAdmin
    ? "Admin"
    : WORKSPACE_ROLE_LABEL[(memberships[0] ?? invitation)?.workspaceRole ?? "member"];
