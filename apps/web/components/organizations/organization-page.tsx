"use client";

import { useState } from "react";
import { useMyOrganizations } from "@repo/hooks";

import { InviteDialog } from "@/components/organizations/invite-dialog";
import { InvitePersonButton } from "@/components/organizations/invite-person-button";
import { LeaveOrganization } from "@/components/organizations/leave-organization";
import { ManagedPeople } from "@/components/organizations/managed-people";
import { MembersTable } from "@/components/organizations/members-table";
import { OrganizationNameForm } from "@/components/organizations/organization-name-form";
import { PageShell } from "@/components/page-shell";
import { managesOrganization } from "@/lib/organizations/org-roles";

interface OrganizationPageProps {
  publicId: string;
  viewerId: string;
}

export function OrganizationPage({ publicId, viewerId }: OrganizationPageProps) {
  const { data: organizations } = useMyOrganizations();
  const [isInviting, setIsInviting] = useState(false);
  const organization = organizations?.find((mine) => mine.publicId === publicId);
  if (!organization) return null;
  const isManager = managesOrganization(organization.orgRole);
  if (isInviting && !isManager) setIsInviting(false);
  const invite = () => setIsInviting(true);

  return (
    <PageShell title="Organization" description={`Name and people of ${organization.name}.`}>
      {isManager && <OrganizationNameForm organization={organization} />}
      <section className="flex min-w-0 flex-col gap-4">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{isManager ? "People" : "Members"}</h2>
          {isManager && <InvitePersonButton onClick={invite} />}
        </div>
        {isManager ? (
          <ManagedPeople organization={organization} viewerId={viewerId} onInvite={invite} />
        ) : (
          <MembersTable organization={organization} viewerId={viewerId} />
        )}
      </section>
      <LeaveOrganization organization={organization} viewerId={viewerId} />
      {isInviting && (
        <InviteDialog organization={organization} onClose={() => setIsInviting(false)} />
      )}
    </PageShell>
  );
}
