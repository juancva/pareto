"use client";

import { useState } from "react";
import { errorText } from "@repo/db/errors";
import {
  useOrganizationInvitations,
  type MyOrganization,
  type PendingInvitation,
} from "@repo/hooks";

import { ErrorState } from "@/components/error-state";
import { OrgRoleBadge } from "@/components/organizations/org-role-badge";
import { WithdrawDialog } from "@/components/organizations/withdraw-dialog";
import { RowMenu } from "@/components/row-menu";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWithOverflowHint,
} from "@/components/ui/table";
import { LocalDateTime } from "@/components/viewer-time";
import { useSendInvitation } from "@/lib/hooks/use-manage-organization";
import { rolesManagedBy } from "@/lib/organizations/org-roles";

export function PendingInvitations({ organization }: { organization: MyOrganization }) {
  const { data: invitations, error, refetch } = useOrganizationInvitations(organization.id);
  const [withdrawing, setWithdrawing] = useState<PendingInvitation | null>(null);

  if (!invitations) {
    return (
      error && (
        <ErrorState
          title="Could not load the invitations"
          description={errorText(error)}
          onRetry={() => refetch()}
        />
      )
    );
  }

  return (
    <>
      {invitations.length > 0 && (
        <section className="flex min-w-0 flex-col gap-4">
          <h2 className="text-lg font-semibold">Pending invitations</h2>
          <TableWithOverflowHint>
            <TableHeader>
              <TableRow suppressHover>
                <TableHead>Email</TableHead>
                <TableHead className="hidden sm:table-cell">Role</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitations.map((invitation) => (
                <InvitationRow
                  key={invitation.email}
                  organization={organization}
                  invitation={invitation}
                  onWithdraw={() => setWithdrawing(invitation)}
                />
              ))}
            </TableBody>
          </TableWithOverflowHint>
        </section>
      )}
      {withdrawing && (
        <WithdrawDialog
          organization={organization}
          invitation={withdrawing}
          onClose={() => setWithdrawing(null)}
        />
      )}
    </>
  );
}

interface InvitationRowProps {
  organization: MyOrganization;
  invitation: PendingInvitation;
  onWithdraw: () => void;
}

function InvitationRow({ organization, invitation, onWithdraw }: InvitationRowProps) {
  const { email, orgRole, expiresAt, isUsable } = invitation;
  const resend = useSendInvitation(organization.id, () =>
    toast.success(`Invitation sent to ${email}`),
  );

  const sendAgain = () =>
    resend.mutate(
      { email, orgRole },
      {
        onError: (error) => toast.error(errorText(error), { id: "organization.invite" }),
      },
    );

  return (
    <TableRow>
      <TableCell>
        <div className="flex min-w-0 flex-col whitespace-normal sm:whitespace-nowrap">
          <span className="text-sm font-medium wrap-anywhere">{email}</span>
          <span className="text-muted-foreground text-xs">
            {isUsable ? (
              <>
                Expires <LocalDateTime iso={expiresAt} />
              </>
            ) : (
              "No longer works. Send it again."
            )}
          </span>
          <div className="pt-1 sm:hidden">
            <OrgRoleBadge orgRole={orgRole} />
          </div>
        </div>
      </TableCell>
      <TableCell className="hidden sm:table-cell">
        <OrgRoleBadge orgRole={orgRole} />
      </TableCell>
      <TableCell>
        {rolesManagedBy(organization.orgRole).includes(orgRole) && (
          <RowMenu about={email}>
            <DropdownMenuItem className="min-h-11" disabled={resend.isPending} onSelect={sendAgain}>
              Send again
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive min-h-11" onSelect={onWithdraw}>
              Withdraw invitation
            </DropdownMenuItem>
          </RowMenu>
        )}
      </TableCell>
    </TableRow>
  );
}
