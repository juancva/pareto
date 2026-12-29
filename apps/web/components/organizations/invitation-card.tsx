"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { errorText } from "@repo/db/errors";
import { useAnswerInvitation, useMyInvitation, useProfile } from "@repo/hooks";
import type { OrgRole } from "@repo/types/auth";

import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { performLogout } from "@/lib/auth/logout";
import { rememberLastOrganization } from "@/lib/organizations/last-visited";
import { INVITATION_ROUTE, PORTAL_ROUTES } from "@/lib/routes";

const ROLE_OFFERED: Record<OrgRole, string> = {
  owner: "an owner",
  admin: "an admin",
  member: "a member",
};

function useSwitchAccount(code: string) {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const switchAccount = async () => {
    setIsSigningOut(true);
    setProblem(null);
    try {
      await performLogout();
    } catch (error) {
      setProblem(errorText(error));
      setIsSigningOut(false);
      return;
    }
    const returnUrl = `${INVITATION_ROUTE}?token=${encodeURIComponent(code)}`;
    window.location.replace(authPageHref("/login", returnUrl));
  };

  return { isSigningOut, problem, switchAccount };
}

export function InvitationCard({ code }: { code: string }) {
  const router = useRouter();
  const { mutate, isPending, isSuccess, error } = useAnswerInvitation();
  const { isSigningOut, problem, switchAccount } = useSwitchAccount(code);
  const { data: profile } = useProfile();
  const isBusy = isPending || isSuccess;
  const { data: latest } = useMyInvitation(code, { enabled: !isBusy && !isSigningOut });
  const [answered, setAnswered] = useState(latest);
  const reading = isBusy ? answered : latest;

  const answer = (accept: boolean) => {
    setAnswered(latest);
    mutate(
      { code, accept },
      {
        onSuccess: (publicId) => {
          if (publicId) rememberLastOrganization(publicId);
          router.replace(PORTAL_ROUTES.home);
        },
      },
    );
  };

  if (!reading || !profile) return null;
  return (
    <Card>
      {"invitation" in reading ? (
        <>
          <InvitationHeader title={`Join ${reading.invitation.organizationName}`}>
            {reading.invitation.invitedBy} invited you to be{" "}
            {ROLE_OFFERED[reading.invitation.orgRole]}. You are signed in as {profile.email}.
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
          email={profile.email}
          isSigningOut={isSigningOut}
          problem={problem}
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
  problem: string | null;
  onSwitchAccount: () => void;
}

function Refusal({ refusal, email, isSigningOut, problem, onSwitchAccount }: RefusalProps) {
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
      <CardContent className="flex flex-col gap-4">
        <FormAlert message={problem} />
        <Button className="min-h-11 w-full" disabled={isSigningOut} onClick={onSwitchAccount}>
          {isSigningOut ? "Signing out..." : "Use another account"}
        </Button>
      </CardContent>
    </>
  );
}
