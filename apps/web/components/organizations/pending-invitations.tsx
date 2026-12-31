"use client";

import { useMemo, useState } from "react";
import type { PaginationState } from "@tanstack/react-table";
import { MailOpenIcon } from "lucide-react";
import { errorText } from "@repo/db/errors";
import {
  useOrganizationInvitations,
  type MyOrganization,
  type PendingInvitation,
} from "@repo/hooks";

import { DataTable } from "@/components/data-table/data-table";
import { invitationColumns } from "@/components/invitation-columns";
import { LoadedContent } from "@/components/loaded-content";
import { InvitePersonButton } from "@/components/organizations/invite-person-button";
import { OrgRoleBadge } from "@/components/organizations/org-role-badge";
import { RowMenu } from "@/components/row-menu";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import { WithdrawInvitationDialog } from "@/components/withdraw-invitation-dialog";
import { localPage } from "@/lib/data-table/local-page";
import { PAGE_SIZE_OPTIONS } from "@/lib/data-table/page-size";
import { useSendInvitation, useWithdrawInvitation } from "@/lib/hooks/use-manage-organization";
import { useOpenRow } from "@/lib/hooks/use-open-row";
import { rolesManagedBy } from "@/lib/organizations/org-roles";

const FIRST_PAGE: PaginationState = { pageIndex: 0, pageSize: PAGE_SIZE_OPTIONS[0] };

interface PendingInvitationsProps {
  organization: MyOrganization;
  onInvite: () => void;
}

export function PendingInvitations({ organization, onInvite }: PendingInvitationsProps) {
  const query = useOrganizationInvitations(organization.id);
  const [pagination, setPagination] = useState(FIRST_PAGE);
  const withdrawal = useWithdrawInvitation(organization.id);
  const [withdrawing, setWithdrawing] = useOpenRow(withdrawal.isIdle ? query.data : undefined);
  const columns = useMemo(
    () => columnsFor(organization, setWithdrawing),
    [organization, setWithdrawing],
  );

  return (
    <LoadedContent name="the invitations" query={query}>
      <DataTable
        columns={columns}
        {...localPage(query.data ?? [], pagination)}
        rowId={({ email }) => email}
        isLoading={!query.data}
        emptyStates={{
          empty: {
            icon: MailOpenIcon,
            title: "No pending invitations",
            description: "Invitations you send stay here until they are accepted.",
            action: <InvitePersonButton size="sm" onClick={onInvite} />,
          },
        }}
        onPaginationChange={setPagination}
      />
      {withdrawing && (
        <WithdrawInvitationDialog
          invitation={withdrawing}
          withdrawal={withdrawal}
          onClose={() => setWithdrawing(null)}
        />
      )}
    </LoadedContent>
  );
}

type OnInvitation = (invitation: PendingInvitation) => void;

function columnsFor(organization: MyOrganization, onWithdraw: OnInvitation) {
  const canManage = ({ orgRole }: PendingInvitation) =>
    rolesManagedBy(organization.orgRole).includes(orgRole);

  return invitationColumns<PendingInvitation>({
    roleBadge: ({ orgRole }) => <OrgRoleBadge orgRole={orgRole} />,
    closedText: (invitation) =>
      `No longer works. ${canManage(invitation) ? "Send it again." : "Only an owner can send it again."}`,
    menu: (invitation) =>
      canManage(invitation) && (
        <InvitationMenu
          organization={organization}
          invitation={invitation}
          onWithdraw={() => onWithdraw(invitation)}
        />
      ),
  });
}

interface InvitationMenuProps {
  organization: MyOrganization;
  invitation: PendingInvitation;
  onWithdraw: () => void;
}

function InvitationMenu({
  organization,
  invitation: { email, orgRole },
  onWithdraw,
}: InvitationMenuProps) {
  const { mutate, isPending } = useSendInvitation(organization, () =>
    toast.success(`Invitation sent to ${email}`),
  );
  const sendAgain = () =>
    mutate(
      { email, orgRole },
      { onError: (error) => toast.error(errorText(error), { id: "organization.invite" }) },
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
