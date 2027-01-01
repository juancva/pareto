"use client";

import { useMemo } from "react";
import { MailOpenIcon } from "lucide-react";
import { useQueryStates } from "nuqs";
import { errorText } from "@repo/db/errors";
import { useWorkspaceInvitations, type MyWorkspace, type PendingInvitation } from "@repo/hooks";

import { pendingInvitationsSearchParams } from "@/app/(app)/portal/w/[workspaceId]/workspace/search-params";
import { DataTable } from "@/components/data-table/data-table";
import { SearchInput } from "@/components/data-table/search-input";
import { invitationColumns } from "@/components/invitation-columns";
import { LoadedContent } from "@/components/loaded-content";
import { InvitePersonButton } from "@/components/workspaces/invite-person-button";
import { WorkspaceRoleBadge } from "@/components/workspaces/workspace-role-badge";
import { RowMenu } from "@/components/row-menu";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import { WithdrawInvitationDialog } from "@/components/withdraw-invitation-dialog";
import { localPage } from "@/lib/data-table/local-page";
import { REPLACE_ENTRY } from "@/lib/data-table/replace-entry";
import { MEMBERS_TOOLBAR } from "@/lib/data-table/toolbar-shapes";
import { useSendInvitation, useWithdrawInvitation } from "@/lib/hooks/use-manage-workspace";
import { useOpenRow } from "@/lib/hooks/use-open-row";
import { useSearchText } from "@/lib/hooks/use-search-text";
import { rolesManagedBy } from "@/lib/workspaces/workspace-roles";

interface PendingInvitationsProps {
  workspace: MyWorkspace;
  onInvite: () => void;
}

export function PendingInvitations({ workspace, onInvite }: PendingInvitationsProps) {
  const query = useWorkspaceInvitations(workspace.id);
  const [{ "pending-page": page, "pending-page-size": pageSize }, setFilters] = useQueryStates(
    pendingInvitationsSearchParams,
  );
  const { search, searchBoxKey, changeSearch, clearSearch } = useSearchText();
  const wanted = search.trim().toLowerCase();
  const found = query.data?.filter(({ email }) => email.toLowerCase().includes(wanted));
  const withdrawal = useWithdrawInvitation(workspace.id);
  const [withdrawing, setWithdrawing] = useOpenRow(withdrawal.isIdle ? query.data : undefined);
  const columns = useMemo(() => columnsFor(workspace, setWithdrawing), [workspace, setWithdrawing]);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="@container">
        <div className={MEMBERS_TOOLBAR.row}>
          <SearchInput
            key={searchBoxKey}
            onChange={(text) => {
              changeSearch(text);
              void setFilters({ "pending-page": null }, REPLACE_ENTRY);
            }}
            placeholder="Email..."
            aria-label="Search invitations"
            className={MEMBERS_TOOLBAR.slots.search}
          />
        </div>
      </div>
      <LoadedContent name="the invitations" query={query}>
        <DataTable
          columns={columns}
          {...localPage(found ?? [], { pageIndex: page - 1, pageSize })}
          rowId={({ email }) => email}
          isLoading={!query.data}
          hasActiveFilters={search !== ""}
          emptyStates={{
            filtered: {
              title: "No matching invitations",
              description: "Try another email, or clear the search.",
              onClear: clearSearch,
            },
            empty: {
              icon: MailOpenIcon,
              title: "No pending invitations",
              description: "Invitations you send stay here until they are accepted.",
              action: <InvitePersonButton size="sm" onClick={onInvite} />,
            },
          }}
          onPaginationChange={({ pageIndex, pageSize: nextSize }, options) =>
            void setFilters(
              { "pending-page": pageIndex + 1, "pending-page-size": nextSize },
              options,
            )
          }
        />
        {withdrawing && (
          <WithdrawInvitationDialog
            invitation={withdrawing}
            withdrawal={withdrawal}
            onClose={() => setWithdrawing(null)}
          />
        )}
      </LoadedContent>
    </div>
  );
}

type OnInvitation = (invitation: PendingInvitation) => void;

function columnsFor(workspace: MyWorkspace, onWithdraw: OnInvitation) {
  const canManage = ({ workspaceRole }: PendingInvitation) =>
    rolesManagedBy(workspace.workspaceRole).includes(workspaceRole);

  return invitationColumns<PendingInvitation>({
    roleBadge: ({ workspaceRole }) => <WorkspaceRoleBadge workspaceRole={workspaceRole} />,
    closedText: (invitation) =>
      `No longer works. ${canManage(invitation) ? "Send it again." : "Only an owner can send it again."}`,
    menu: (invitation) =>
      canManage(invitation) && (
        <InvitationMenu
          workspace={workspace}
          invitation={invitation}
          onWithdraw={() => onWithdraw(invitation)}
        />
      ),
  });
}

interface InvitationMenuProps {
  workspace: MyWorkspace;
  invitation: PendingInvitation;
  onWithdraw: () => void;
}

function InvitationMenu({
  workspace,
  invitation: { email, workspaceRole },
  onWithdraw,
}: InvitationMenuProps) {
  const { mutateAsync, isPending } = useSendInvitation(workspace, () =>
    toast.success(`Invitation sent to ${email}`),
  );
  const sendAgain = () =>
    mutateAsync({ email, workspaceRole }).catch((error) =>
      toast.error(errorText(error), { id: "workspace.invite" }),
    );

  return (
    <RowMenu about={email}>
      <DropdownMenuItem disabled={isPending} onSelect={sendAgain}>
        Send again
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem className="text-destructive" onSelect={onWithdraw}>
        Withdraw invitation
      </DropdownMenuItem>
    </RowMenu>
  );
}
