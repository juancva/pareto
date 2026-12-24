"use client";

import { useEffect, useState } from "react";
import { useMyOrganizations } from "@repo/hooks";

import { OrganizationNotice } from "@/components/organizations/organization-notice";
import { rememberLastOrganization } from "@/lib/organizations/last-visited";

interface OrganizationGateProps {
  organizationId: string;
  children: React.ReactNode;
}

export function OrganizationGate({ organizationId, children }: OrganizationGateProps) {
  const { data: organizations, isFetching } = useMyOrganizations();
  const current = organizations?.find(({ id }) => id === organizationId);
  const isMember = current !== undefined;
  const [lastName, setLastName] = useState<string>();
  if (current && current.name !== lastName) setLastName(current.name);

  useEffect(() => {
    if (isMember) rememberLastOrganization(organizationId);
  }, [isMember, organizationId]);

  if (isMember) return children;
  if (isFetching) return null;

  return lastName === undefined ? (
    <OrganizationNotice
      title="This organization is not available to you"
      description="The link is wrong, or you are not a member."
      next={organizations?.[0]}
    />
  ) : (
    <OrganizationNotice
      title={`You no longer have access to ${lastName}`}
      description="Someone removed you, or the organization no longer exists."
      next={organizations?.[0]}
    />
  );
}
