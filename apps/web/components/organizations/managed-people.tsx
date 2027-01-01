"use client";

import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useOrganizationInvitations, type MyOrganization } from "@repo/hooks";

import { MembersTable } from "@/components/organizations/members-table";
import { PendingInvitations } from "@/components/organizations/pending-invitations";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ORGANIZATION_PEOPLE_TAB_LABELS,
  DEFAULT_ORGANIZATION_PEOPLE_TAB,
  PEOPLE_TAB_PARAM,
  type OrganizationPeopleTab,
} from "@/lib/routes";

const PEOPLE_TABS = ["members", "pending"] as const satisfies readonly OrganizationPeopleTab[];

interface ManagedPeopleProps {
  organization: MyOrganization;
  viewerId: string;
  onInvite: () => void;
}

export function ManagedPeople({ organization, viewerId, onInvite }: ManagedPeopleProps) {
  const [tab, setTab] = useQueryState(
    PEOPLE_TAB_PARAM,
    parseAsStringLiteral(PEOPLE_TABS).withDefault(DEFAULT_ORGANIZATION_PEOPLE_TAB),
  );
  const { data: invitations } = useOrganizationInvitations(organization.id);

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => void setTab(PEOPLE_TABS.find((name) => name === value) ?? null)}
      className="min-w-0 gap-4"
    >
      <TabsList
        variant="line"
        aria-label="People"
        className="border-border-divider w-full justify-start border-b"
      >
        <TabsTrigger value="members" className="flex-none">
          {ORGANIZATION_PEOPLE_TAB_LABELS.members}
        </TabsTrigger>
        <TabsTrigger value="pending" className="flex-none">
          {ORGANIZATION_PEOPLE_TAB_LABELS.pending}{" "}
          {invitations && invitations.length > 0 && (
            <Badge variant="secondary">{invitations.length}</Badge>
          )}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="members" forceMount hidden={tab !== "members"}>
        <MembersTable organization={organization} viewerId={viewerId} />
      </TabsContent>
      <TabsContent value="pending" forceMount hidden={tab !== "pending"}>
        <PendingInvitations organization={organization} onInvite={onInvite} />
      </TabsContent>
    </Tabs>
  );
}
