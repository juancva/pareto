"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { errorText, toAppError } from "@repo/db/errors";
import { personalChannel, useAnswerInvitation, type MyInvitation } from "@repo/hooks";
import type { OrgRole } from "@repo/types/auth";

import { RealtimeRefreshListener } from "@/components/realtime/realtime-refresh-listener";
import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { performLogout } from "@/lib/auth/logout";
import { INVITATION_ROUTE, PORTAL_ROUTES, organizationRoot } from "@/lib/routes";

export type InvitationReading =
  { invitation: MyInvitation } | { refusal: "invitation_closed" | "invitation_for_another" };

interface InvitationCardProps {
  code: string;
  email: string;
  reading: InvitationReading;
}

const ROLE_OFFERED: Record<OrgRole, string> = {
  owner: "an owner",
  admin: "an admin",
  member: "a member",
};

export function InvitationCard({ code, email, reading }: InvitationCardProps) {
  const router = useRouter();
  const { mutate, isPending, isSuccess, error } = useAnswerInvitation();
  const isBusy = isPending || isSuccess;

  const answer = (accept: boolean) =>
    mutate(
      { code, accept },
      {
        onSuccess: (organizationId) =>
          router.replace(organizationId ? organizationRoot(organizationId) : PORTAL_ROUTES.home),
        onError: (failure) => {
          if (toAppError(failure).code !== "network") router.refresh();
        },
      },
    );

  return (
    <Card>
      {!isBusy && (
        <RealtimeRefreshListener
          channel={personalChannel}
          event="organizations_changed"
          alsoOnConnect
        />
      )}
      {"invitation" in reading ? (
        <>
          <InvitationHeader title={`Join ${reading.invitation.organizationName}`}>
            {reading.invitation.invitedBy} invited you to be{" "}
            {ROLE_OFFERED[reading.invitation.orgRole]}. You are signed in as {email}.
          </InvitationHeader>
          <CardContent className="flex flex-col gap-4">
            <FormAlert message={error && errorText(error)} />
            <div className="flex flex-col gap-2">
              <Button className="min-h-11" disabled={isBusy} onClick={() => answer(true)}>
                {isBusy ? "One moment..." : "Accept invitation"}
              </Button>
              <Button
                variant="outline"
                className="min-h-11"
                disabled={isBusy}
                onClick={() => answer(false)}
              >
                Decline invitation
              </Button>
            </div>
          </CardContent>
        </>
      ) : (
        <Refusal refusal={reading.refusal} code={code} email={email} />
      )}
    </Card>
  );
}

function InvitationHeader({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <CardHeader>
      <CardTitle className="text-2xl">
        <h1 className="break-words">{title}</h1>
      </CardTitle>
      <CardDescription className="break-words">{children}</CardDescription>
    </CardHeader>
  );
}

function Refusal({
  refusal,
  code,
  email,
}: {
  refusal: "invitation_closed" | "invitation_for_another";
  code: string;
  email: string;
}) {
  const [isSigningOut, setIsSigningOut] = useState(false);
  if (refusal === "invitation_closed") {
    return (
      <>
        <InvitationHeader title="This invitation no longer works">
          It expired, was used or was withdrawn. Ask the person who invited you for a new one.
        </InvitationHeader>
        <CardContent>
          <Button asChild variant="outline" className="min-h-11 w-full">
            <Link href={PORTAL_ROUTES.home}>Go to my organization</Link>
          </Button>
        </CardContent>
      </>
    );
  }

  const switchAccount = async () => {
    setIsSigningOut(true);
    await performLogout();
    const returnUrl = `${INVITATION_ROUTE}?token=${encodeURIComponent(code)}`;
    window.location.replace(authPageHref("/login", { returnUrl }));
  };

  return (
    <>
      <InvitationHeader title="This invitation is for another address">
        You are signed in as {email}. Sign in with the address that received the email.
      </InvitationHeader>
      <CardContent>
        <Button className="min-h-11 w-full" disabled={isSigningOut} onClick={switchAccount}>
          {isSigningOut ? "Signing out..." : "Use another account"}
        </Button>
      </CardContent>
    </>
  );
}
