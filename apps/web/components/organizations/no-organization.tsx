"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useMyOrganizations } from "@repo/hooks";

import { OrganizationNotice } from "@/components/organizations/organization-notice";
import { organizationRoot } from "@/lib/routes";

export function NoOrganization() {
  const router = useRouter();
  const { data: organizations, error, isFetching, isPaused } = useMyOrganizations();
  const isCurrent = !isFetching && !isPaused && !error;
  const joinedId = isCurrent ? organizations?.[0]?.id : undefined;

  useEffect(() => {
    if (joinedId) router.replace(organizationRoot(joinedId));
  }, [joinedId, router]);

  return (
    <OrganizationNotice
      title="You do not belong to an organization"
      description="Your account stays as it is."
    />
  );
}
