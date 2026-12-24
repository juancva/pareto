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
  const [emailToWithdraw, setEmailToWithdraw] = useState<string | null>(null);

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

  const withdrawing = invitations.find(
    ({ email, orgRole }) =>
      email === emailToWithdraw && rolesManagedBy(organization.orgRole).includes(orgRole),
  );
  if (emailToWithdraw && !withdrawing) setEmailToWithdraw(null);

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
                  onWithdraw={() => setEmailToWithdraw(invitation.email)}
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
          onClose={() => setEmailToWithdraw(null)}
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
