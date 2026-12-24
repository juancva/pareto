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
  const { data: organizations } = useMyOrganizations();
  const current = organizations?.find(({ id }) => id === organizationId);
  const [lastName, setLastName] = useState<string>();
  if (current && current.name !== lastName) setLastName(current.name);

  useEffect(() => rememberLastOrganization(organizationId), [organizationId]);

  if (organizations && !current && lastName !== undefined) {
    return (
      <OrganizationNotice
        title={`You no longer have access to ${lastName}`}
        description="Someone removed you, or the organization no longer exists."
        next={organizations[0]}
      />
    );
  }

  return children;
}
