"use client";

import { TriangleAlert } from "lucide-react";
import { useAppInvitations, type AppInvitation } from "@repo/hooks";
import { isSameEmail } from "@repo/validators";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LocalDateTime } from "@/components/viewer-time";
import { APP_ROLE_LABEL } from "@/lib/admin/utils";
import { useIsUsable } from "@/lib/hooks/use-is-usable";

interface PendingInvitationWarningProps {
  email: string;
  isSending: boolean;
  onSendAgain: () => void;
}

export function PendingInvitationWarning({
  email,
  isSending,
  onSendAgain,
}: PendingInvitationWarningProps) {
  const { data, isPending } = useAppInvitations({ page: 1, pageSize: 100, search: email });
  const invitation = data?.invitations.find((found) => isSameEmail(found.email, email));
  const wasClosedMeanwhile = data !== undefined && !invitation;
  if (isPending || wasClosedMeanwhile) return null;

  return (
    <Alert>
      <TriangleAlert aria-hidden="true" />
      <AlertDescription>
        {invitation ? (
          <Offer invitation={invitation} />
        ) : (
          "This address already has a pending invitation."
        )}{" "}
        Sending it again replaces its link and uses the role below.
      </AlertDescription>
      <Button
        type="button"
        variant="outline"
        className="col-start-2 mt-2 justify-self-start"
        disabled={isSending}
        onClick={onSendAgain}
      >
        Send again
      </Button>
    </Alert>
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
