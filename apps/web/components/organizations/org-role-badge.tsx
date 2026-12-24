import type { OrgRole } from "@repo/types/auth";

import { Badge } from "@/components/ui/badge";
import { ORG_ROLE_LABEL } from "@/lib/organizations/org-roles";

export function OrgRoleBadge({ orgRole }: { orgRole: OrgRole }) {
  return (
    <Badge variant={orgRole === "member" ? "secondary" : "default"}>
      {ORG_ROLE_LABEL[orgRole]}
    </Badge>
  );
}
