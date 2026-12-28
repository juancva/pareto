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
  const joined = isCurrent ? organizations?.[0] : undefined;
  const joinedRoot = joined && organizationRoot(joined.publicId);

  useEffect(() => {
    if (joinedRoot) router.replace(joinedRoot);
  }, [joinedRoot, router]);

  return (
    <OrganizationNotice
      title="You do not belong to an organization"
      description="Your account stays as it is."
    />
  );
}
