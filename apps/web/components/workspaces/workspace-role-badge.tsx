import type { WorkspaceRole } from "@repo/types/auth";

import { Badge } from "@/components/ui/badge";
import { WORKSPACE_ROLE_LABEL } from "@/lib/workspaces/workspace-roles";

export function WorkspaceRoleBadge({ workspaceRole }: { workspaceRole: WorkspaceRole }) {
  return <Badge variant="secondary">{WORKSPACE_ROLE_LABEL[workspaceRole]}</Badge>;
}
