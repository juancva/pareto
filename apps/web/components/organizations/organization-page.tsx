"use client";

import { useState } from "react";
import { UserPlusIcon } from "lucide-react";
import { useMyOrganizations } from "@repo/hooks";
import { isNamedBy, type PublicIdSelector } from "@repo/utils";

import { InviteDialog } from "@/components/organizations/invite-dialog";
import { LeaveOrganization } from "@/components/organizations/leave-organization";
import { MembersTable } from "@/components/organizations/members-table";
import { OrganizationNameForm } from "@/components/organizations/organization-name-form";
import { PendingInvitations } from "@/components/organizations/pending-invitations";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { managesOrganization } from "@/lib/organizations/org-roles";

interface OrganizationPageProps {
  selector: PublicIdSelector;
  viewerId: string;
}

export function OrganizationPage({ selector, viewerId }: OrganizationPageProps) {
  const { data: organizations } = useMyOrganizations();
  const [isInviting, setIsInviting] = useState(false);
  const organization = organizations?.find((candidate) => isNamedBy(candidate, selector));
  if (!organization) return null;
  const isManager = managesOrganization(organization.orgRole);
  if (isInviting && !isManager) setIsInviting(false);

  return (
    <PageShell title="Organization" description={`Name and people of ${organization.name}.`}>
      {isManager && <OrganizationNameForm organization={organization} />}
      <section className="flex min-w-0 flex-col gap-4">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Members</h2>
          {isManager && (
            <Button variant="outline" className="min-h-11" onClick={() => setIsInviting(true)}>
              <UserPlusIcon aria-hidden="true" />
              Invite a person
            </Button>
          )}
        </div>
        <MembersTable organization={organization} viewerId={viewerId} />
      </section>
      {isManager && <PendingInvitations organization={organization} />}
      <LeaveOrganization organization={organization} viewerId={viewerId} />
      {isInviting && (
        <InviteDialog organization={organization} onClose={() => setIsInviting(false)} />
      )}
    </PageShell>
  );
}
