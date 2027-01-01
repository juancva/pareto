"use client";

import { useCallback, useState } from "react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import {
  useAdminUsers,
  useAppInvitations,
  type AdminUser,
  type AdminUsersParams,
  type AppInvitation,
} from "@repo/hooks";

import { APP_INVITATIONS_COUNT_PARAMS, onlyThisUser } from "@/app/(app)/admin/users/search-params";
import { AdminUsersTable } from "@/components/admin/admin-users-table";
import { EditUserDialog } from "@/components/admin/edit-user-dialog";
import { InviteUserDialog } from "@/components/admin/invite-user-dialog";
import { PendingAppInvitations } from "@/components/admin/pending-app-invitations";
import { ResetPasswordDialog } from "@/components/admin/reset-password-dialog";
import type { UserAction } from "@/components/admin/user-row-actions";
import { UserStatusDialog } from "@/components/admin/user-status-dialog";
import { useUsersTableState } from "@/components/admin/use-users-table-state";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  APP_PEOPLE_TAB_LABELS,
  DEFAULT_APP_PEOPLE_TAB,
  PEOPLE_TAB_PARAM,
  type AppPeopleTab,
} from "@/lib/routes";

const PEOPLE_TABS = ["users", "pending"] as const satisfies readonly AppPeopleTab[];

type DialogTarget =
  { action: UserAction; user: AdminUser } | { action: "invite"; sentBefore?: AppInvitation };

export function ManagedUsers({ currentUserId }: { currentUserId: string }) {
  const [tab, setTab] = useQueryState(
    PEOPLE_TAB_PARAM,
    parseAsStringLiteral(PEOPLE_TABS).withDefault(DEFAULT_APP_PEOPLE_TAB),
  );
  const table = useUsersTableState();
  const { data: invitations } = useAppInvitations(APP_INVITATIONS_COUNT_PARAMS);
  const [target, setTarget] = useState<DialogTarget | null>(null);
  const invite = () => setTarget({ action: "invite" });
  const act = useCallback((action: UserAction, user: AdminUser) => setTarget({ action, user }), []);
  const sendAgain = useCallback(
    (sentBefore: AppInvitation) => setTarget({ action: "invite", sentBefore }),
    [],
  );

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => void setTab(PEOPLE_TABS.find((name) => name === value) ?? null)}
      className="min-w-0 gap-4"
    >
      <TabsList aria-label="People">
        <TabsTrigger value="users">{APP_PEOPLE_TAB_LABELS.users}</TabsTrigger>
        <TabsTrigger value="pending">
          {APP_PEOPLE_TAB_LABELS.pending}{" "}
          {invitations && invitations.total > 0 && (
            <Badge variant="secondary">{invitations.total}</Badge>
          )}
        </TabsTrigger>
      </TabsList>
      <TabsContent
        value="users"
        forceMount
        hidden={tab !== "users"}
        className="flex min-w-0 flex-col gap-4"
      >
        <AdminUsersTable
          currentUserId={currentUserId}
          table={table}
          onInvite={invite}
          onAction={act}
        />
      </TabsContent>
      <TabsContent
        value="pending"
        forceMount
        hidden={tab !== "pending"}
        className="flex min-w-0 flex-col gap-4"
      >
        <PendingAppInvitations onInvite={invite} onSendAgain={sendAgain} />
      </TabsContent>

      <UserDialogs
        target={target}
        params={table.params}
        currentUserId={currentUserId}
        onEditUser={(user) => setTarget({ action: "edit", user })}
        onShowUser={(user) => {
          table.showOnly(user.email);
          if (tab !== "users") void setTab("users");
          setTarget(null);
        }}
        onClose={() => setTarget(null)}
      />
    </Tabs>
  );
}

interface UserDialogsProps {
  target: DialogTarget | null;
  params: AdminUsersParams;
  currentUserId: string;
  onEditUser: (user: AdminUser) => void;
  onShowUser: (user: AdminUser) => void;
  onClose: () => void;
}

function UserDialogs({ target, params, ...dialog }: UserDialogsProps) {
  const { data } = useAdminUsers(target && "user" in target ? onlyThisUser(target.user) : params);
  if (!target) return null;
  if (target.action === "invite") {
    return <InviteUserDialog sentBefore={target.sentBefore} {...dialog} />;
  }

  const { currentUserId, onClose } = dialog;
  const found = data?.users.find(({ id }) => id === target.user.id);
  const latest = found && found.updatedAt >= target.user.updatedAt ? found : target.user;
  switch (target.action) {
    case "edit":
      return <EditUserDialog user={latest} currentUserId={currentUserId} onClose={onClose} />;
    case "reset-password":
      return <ResetPasswordDialog user={latest} onClose={onClose} />;
    case "status":
      return <UserStatusDialog user={latest} onClose={onClose} />;
  }
}
