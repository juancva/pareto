"use client";

import { useMemo } from "react";
import { MailOpenIcon } from "lucide-react";
import { useQueryStates } from "nuqs";
import { errorText } from "@repo/db/errors";
import {
  useOrganizationInvitations,
  type MyOrganization,
  type PendingInvitation,
} from "@repo/hooks";

import { pendingInvitationsSearchParams } from "@/app/(app)/portal/o/[organizationId]/organization/search-params";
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
import { useSendInvitation, useWithdrawInvitation } from "@/lib/hooks/use-manage-organization";
import { useOpenRow } from "@/lib/hooks/use-open-row";
import { rolesManagedBy } from "@/lib/organizations/org-roles";

interface PendingInvitationsProps {
  organization: MyOrganization;
  onInvite: () => void;
}

export function PendingInvitations({ organization, onInvite }: PendingInvitationsProps) {
  const query = useOrganizationInvitations(organization.id);
  const [{ "pending-page": page, "pending-page-size": pageSize }, setFilters] = useQueryStates(
    pendingInvitationsSearchParams,
  );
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
        {...localPage(query.data ?? [], { pageIndex: page - 1, pageSize })}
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
        onPaginationChange={({ pageIndex, pageSize: wanted }, options) =>
          void setFilters({ "pending-page": pageIndex + 1, "pending-page-size": wanted }, options)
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
  const { mutateAsync, isPending } = useSendInvitation(organization, () =>
    toast.success(`Invitation sent to ${email}`),
  );
  const sendAgain = () =>
    mutateAsync({ email, orgRole }).catch((error) =>
      toast.error(errorText(error), { id: "organization.invite" }),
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
