"use client";

import { usePathname } from "next/navigation";
import { useMyOrganizations } from "@repo/hooks";

import { isUnderPortal, openOrganizationRoot, organizationRoot } from "@/lib/routes";

export function useOpenOrganization() {
  const pathname = usePathname() ?? "";
  const isOnPortal = isUnderPortal(pathname);
  const { data, isLoading } = useMyOrganizations({ enabled: isOnPortal });
  const organizations = isOnPortal && data ? data : [];
  const root = openOrganizationRoot(pathname);

  return {
    organizations,
    isLoading,
    current: organizations.find(({ id }) => organizationRoot(id) === root),
  };
}
