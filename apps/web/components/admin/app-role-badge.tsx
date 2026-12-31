import type { AppRole } from "@repo/types/auth";

import { Badge } from "@/components/ui/badge";
import { APP_ROLE_LABEL } from "@/lib/admin/utils";

export function AppRoleBadge({ appRole }: { appRole: AppRole }) {
  return (
    <Badge variant="secondary" className="pointer-events-none">
      {APP_ROLE_LABEL[appRole]}
    </Badge>
  );
}
