"use client";

import { usePathname } from "next/navigation";
import { useMyOrganizations } from "@repo/hooks";
import { isNamedBy } from "@repo/utils";

import { isUnderPortal, openOrganization } from "@/lib/routes";

export function useOpenOrganization() {
  const pathname = usePathname() ?? "";
  const isOnPortal = isUnderPortal(pathname);
  const { data, isLoading } = useMyOrganizations({ enabled: isOnPortal });
  const organizations = isOnPortal && data ? data : [];
  const open = openOrganization(pathname);

  return {
    organizations,
    isLoading,
    current: open
      ? organizations.find((organization) => isNamedBy(organization, open.selector))
      : undefined,
  };
}
