"use client";

import { useState } from "react";
import { errorText } from "@repo/db/errors";
import {
  useOrganizationInvitations,
  type MyOrganization,
  type PendingInvitation,
} from "@repo/hooks";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { ErrorState } from "@/components/error-state";
import { OrgRoleBadge } from "@/components/organizations/org-role-badge";
import { RowMenu } from "@/components/organizations/row-menu";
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
import { useSendInvitation, useWithdrawInvitation } from "@/lib/hooks/use-manage-organization";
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
                <TableHead>Role</TableHead>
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
  const resend = useSendInvitation(organization.id);

  const sendAgain = () =>
    resend.mutate(
      { email, orgRole },
      {
        onSuccess: () => toast.success(`Invitation sent to ${email}`),
        onError: (error) => toast.error(errorText(error)),
      },
    );

  return (
    <TableRow>
      <TableCell>
        <div className="flex max-w-44 min-w-0 flex-col whitespace-normal sm:max-w-none sm:whitespace-nowrap">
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
        </div>
      </TableCell>
      <TableCell>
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

interface WithdrawDialogProps {
  organization: MyOrganization;
  invitation: PendingInvitation;
  onClose: () => void;
}

function WithdrawDialog({ organization, invitation, onClose }: WithdrawDialogProps) {
  const withdrawal = useWithdrawInvitation(organization.id);

  const confirm = () =>
    withdrawal.mutate(invitation.id, {
      onSuccess: () => {
        toast.success("Invitation withdrawn");
        onClose();
      },
    });

  return (
    <ConfirmDialog
      title="Withdraw invitation"
      verb="Withdraw"
      change={withdrawal}
      onConfirm={confirm}
      onClose={onClose}
    >
      The link sent to <span className="text-foreground font-medium">{invitation.email}</span> stops
      working.
    </ConfirmDialog>
  );
}
