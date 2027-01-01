"use client";

import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useWorkspaceInvitations, type MyWorkspace } from "@repo/hooks";

import { MembersTable } from "@/components/workspaces/members-table";
import { PendingInvitations } from "@/components/workspaces/pending-invitations";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  WORKSPACE_PEOPLE_TAB_LABELS,
  DEFAULT_WORKSPACE_PEOPLE_TAB,
  PEOPLE_TAB_PARAM,
  type WorkspacePeopleTab,
} from "@/lib/routes";

const PEOPLE_TABS = ["members", "pending"] as const satisfies readonly WorkspacePeopleTab[];

interface ManagedPeopleProps {
  workspace: MyWorkspace;
  viewerId: string;
  onInvite: () => void;
}

export function ManagedPeople({ workspace, viewerId, onInvite }: ManagedPeopleProps) {
  const [tab, setTab] = useQueryState(
    PEOPLE_TAB_PARAM,
    parseAsStringLiteral(PEOPLE_TABS).withDefault(DEFAULT_WORKSPACE_PEOPLE_TAB),
  );
  const { data: invitations } = useWorkspaceInvitations(workspace.id);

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
          {WORKSPACE_PEOPLE_TAB_LABELS.members}
        </TabsTrigger>
        <TabsTrigger value="pending" className="flex-none">
          {WORKSPACE_PEOPLE_TAB_LABELS.pending}{" "}
          {invitations && invitations.length > 0 && (
            <Badge variant="secondary">{invitations.length}</Badge>
          )}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="members" forceMount hidden={tab !== "members"}>
        <MembersTable workspace={workspace} viewerId={viewerId} />
      </TabsContent>
      <TabsContent value="pending" forceMount hidden={tab !== "pending"}>
        <PendingInvitations workspace={workspace} onInvite={onInvite} />
      </TabsContent>
    </Tabs>
  );
}
