"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { errorText } from "@repo/db/errors";
import { useAnswerInvitation, useMyInvitation } from "@repo/hooks";
import type { OrgRole } from "@repo/types/auth";

import { FormAlert } from "@/components/form-alert";
import { usePublicIdOutput } from "@/components/providers/public-id-output-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { performLogout } from "@/lib/auth/logout";
import { INVITATION_ROUTE, PORTAL_ROUTES, organizationRoot } from "@/lib/routes";

interface InvitationCardProps {
  code: string;
  email: string;
}

const ROLE_OFFERED: Record<OrgRole, string> = {
  owner: "an owner",
  admin: "an admin",
  member: "a member",
};

export function InvitationCard({ code, email }: InvitationCardProps) {
  const router = useRouter();
  const output = usePublicIdOutput();
  const { mutate, isPending, isSuccess, error } = useAnswerInvitation();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const isBusy = isPending || isSuccess;
  const { data: latest } = useMyInvitation(code, { enabled: !isBusy && !isSigningOut });
  const [answered, setAnswered] = useState(latest);
  const reading = isBusy ? answered : latest;

  const answer = (accept: boolean) => {
    setAnswered(latest);
    mutate(
      { code, accept },
      {
        onSuccess: (organizationId) =>
          router.replace(
            organizationId ? organizationRoot({ id: organizationId }, output) : PORTAL_ROUTES.home,
          ),
      },
    );
  };

  const switchAccount = async () => {
    setIsSigningOut(true);
    await performLogout();
    const returnUrl = `${INVITATION_ROUTE}?token=${encodeURIComponent(code)}`;
    window.location.replace(authPageHref("/login", returnUrl));
  };

  if (!reading) return null;
  return (
    <Card>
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
        <Refusal
          refusal={reading.refusal}
          email={email}
          isSigningOut={isSigningOut}
          onSwitchAccount={switchAccount}
        />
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

interface RefusalProps {
  refusal: "invitation_closed" | "invitation_for_another";
  email: string;
  isSigningOut: boolean;
  onSwitchAccount: () => void;
}

function Refusal({ refusal, email, isSigningOut, onSwitchAccount }: RefusalProps) {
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

  return (
    <>
      <InvitationHeader title="This invitation is for another address">
        You are signed in as {email}. Sign in with the address that received the email.
      </InvitationHeader>
      <CardContent>
        <Button className="min-h-11 w-full" disabled={isSigningOut} onClick={onSwitchAccount}>
          {isSigningOut ? "Signing out..." : "Use another account"}
        </Button>
      </CardContent>
    </>
  );
}
