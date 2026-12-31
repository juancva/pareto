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

import { APP_INVITATIONS_COUNT_PARAMS } from "@/app/(app)/admin/users/search-params";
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
  | { action: UserAction; user: AdminUser; foundWith?: AdminUsersParams }
  | { action: "invite"; sentBefore?: AppInvitation };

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
      className="min-w-0 gap-6"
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
        className="flex min-w-0 flex-col gap-6"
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
        className="flex min-w-0 flex-col gap-6"
      >
        <PendingAppInvitations onInvite={invite} onSendAgain={sendAgain} />
      </TabsContent>

      <UserDialogs
        target={target}
        params={table.params}
        currentUserId={currentUserId}
        onEditUser={(user, foundWith) => setTarget({ action: "edit", user, foundWith })}
        onShowUser={(user) => {
          table.showOnly(user.email);
          void setTab("users");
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
  onEditUser: (user: AdminUser, foundWith: AdminUsersParams) => void;
  onShowUser: (user: AdminUser) => void;
  onClose: () => void;
}

function UserDialogs({ target, params, ...dialog }: UserDialogsProps) {
  const foundWith = target && "foundWith" in target ? target.foundWith : undefined;
  const { data } = useAdminUsers(foundWith ?? params);
  if (!target) return null;
  if (target.action === "invite") {
    return <InviteUserDialog sentBefore={target.sentBefore} {...dialog} />;
  }

  const { currentUserId, onClose } = dialog;
  const latest = data?.users.find(({ id }) => id === target.user.id) ?? target.user;
  switch (target.action) {
    case "edit":
      return <EditUserDialog user={latest} currentUserId={currentUserId} onClose={onClose} />;
    case "reset-password":
      return <ResetPasswordDialog user={target.user} onClose={onClose} />;
    case "status":
      return <UserStatusDialog user={latest} onClose={onClose} />;
  }
}
