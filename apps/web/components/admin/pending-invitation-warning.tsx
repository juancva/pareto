"use client";

import { useAppInvitations, type AppInvitation } from "@repo/hooks";
import { isSameEmail } from "@repo/validators";

import { WarningAlert } from "@/components/admin/warning-alert";
import { LocalDateTime } from "@/components/viewer-time";
import { APP_ROLE_LABEL } from "@/lib/admin/utils";
import { useIsUsable } from "@/lib/hooks/use-is-usable";

interface PendingInvitationWarningProps {
  email: string;
  isSending: boolean;
  onSendAgain: (seen: AppInvitation) => void;
}

export function PendingInvitationWarning({
  email,
  isSending,
  onSendAgain,
}: PendingInvitationWarningProps) {
  const { data, isPending } = useAppInvitations({ page: 1, pageSize: 1, search: email });
  const invitation = data?.invitations.find((found) => isSameEmail(found.email, email));
  const wasClosedMeanwhile = data !== undefined && !invitation;
  if (isPending || wasClosedMeanwhile) return null;
  if (!invitation) {
    return (
      <WarningAlert>
        This address already has a pending invitation, but it could not be loaded. Reload the page
        to send it again.
      </WarningAlert>
    );
  }

  return (
    <WarningAlert
      action={{
        label: "Send again",
        isDisabled: isSending,
        onClick: () => onSendAgain(invitation),
      }}
    >
      <Offer invitation={invitation} /> Sending it again replaces its link and uses the role below.
    </WarningAlert>
  );
}

function Offer({ invitation }: { invitation: AppInvitation }) {
  const isUsable = useIsUsable(invitation);
  return (
    <>
      This address already has a pending invitation as {APP_ROLE_LABEL[invitation.appRole]}.{" "}
      {isUsable ? (
        <>
          It expires <LocalDateTime iso={invitation.expiresAt} />.
        </>
      ) : (
        "It no longer works."
      )}
    </>
  );
}
