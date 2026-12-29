"use client";

import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useOrganizationInvitations, type MyOrganization } from "@repo/hooks";

import { MembersTable } from "@/components/organizations/members-table";
import { PendingInvitations } from "@/components/organizations/pending-invitations";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const PEOPLE_TABS = ["members", "pending"] as const;

const TRIGGER_CLASS =
  "flex-none data-active:border-transparent data-active:bg-transparent dark:data-active:border-transparent dark:data-active:bg-transparent";

interface ManagedPeopleProps {
  organization: MyOrganization;
  viewerId: string;
}

export function ManagedPeople({ organization, viewerId }: ManagedPeopleProps) {
  const [tab, setTab] = useQueryState(
    "people",
    parseAsStringLiteral(PEOPLE_TABS).withDefault("members"),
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
        className="border-border-divider w-full justify-start border-b group-data-horizontal/tabs:h-11"
      >
        <TabsTrigger value="members" className={TRIGGER_CLASS}>
          Members
        </TabsTrigger>
        <TabsTrigger value="pending" className={TRIGGER_CLASS}>
          Pending invitations{" "}
          {invitations && invitations.length > 0 && (
            <Badge variant="secondary">{invitations.length}</Badge>
          )}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="members" forceMount hidden={tab !== "members"}>
        <MembersTable organization={organization} viewerId={viewerId} />
      </TabsContent>
      <TabsContent value="pending">
        <PendingInvitations organization={organization} />
      </TabsContent>
    </Tabs>
  );
}
