"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useMyOrganizations } from "@repo/hooks";

import { OrganizationNotice } from "@/components/organizations/organization-notice";
import { usePublicIdOutput } from "@/components/providers/public-id-output-provider";
import { organizationRoot } from "@/lib/routes";

export function NoOrganization() {
  const router = useRouter();
  const { data: organizations, error, isFetching, isPaused } = useMyOrganizations();
  const isCurrent = !isFetching && !isPaused && !error;
  const output = usePublicIdOutput();
  const joined = isCurrent ? organizations?.[0] : undefined;
  const joinedRoot = joined && organizationRoot(joined, output);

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
