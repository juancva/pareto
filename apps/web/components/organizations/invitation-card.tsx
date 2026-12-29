"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { errorText } from "@repo/db/errors";
import { useAnswerInvitation, useMyInvitation, useProfile } from "@repo/hooks";
import type { OrgRole } from "@repo/types/auth";

import { AuthStep } from "@/components/auth/auth-step";
import { FormAlert } from "@/components/form-alert";
import { LoadedContent } from "@/components/loaded-content";
import { Button } from "@/components/ui/button";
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

function useInvitation(code: string, { isPaused }: { isPaused: boolean }) {
  const invitation = useMyInvitation(code, { enabled: !isPaused });
  const profile = useProfile();
  const reading = invitation.data;
  const email = profile.data?.email;

  return {
    data: reading && email ? { reading, email } : undefined,
    error: isPaused ? null : (invitation.error ?? profile.error),
    isFetching: invitation.isFetching || profile.isFetching,
    refetch: () => Promise.all([invitation.refetch(), profile.refetch()]),
  };
}

export function InvitationCard({ code }: { code: string }) {
  const router = useRouter();
  const { mutate, isPending, isSuccess, error } = useAnswerInvitation();
  const { isSigningOut, problem, switchAccount } = useSwitchAccount(code);
  const isBusy = isPending || isSuccess;
  const query = useInvitation(code, { isPaused: isBusy || isSigningOut });
  const [answered, setAnswered] = useState(query.data);
  const shown = isBusy ? answered : query.data;

  const answer = (accept: boolean) => {
    setAnswered(query.data);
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

  return (
    <LoadedContent name="this invitation" query={query}>
      {shown && "invitation" in shown.reading && (
        <AuthStep
          title={`Join ${shown.reading.invitation.organizationName}`}
          description={`${shown.reading.invitation.invitedBy} invited you to be ${ROLE_OFFERED[shown.reading.invitation.orgRole]}. You are signed in as ${shown.email}.`}
        >
          <FormAlert message={error && errorText(error)} />
          <div className="flex flex-col gap-2">
            <Button disabled={isBusy} onClick={() => answer(true)}>
              {isBusy ? "One moment..." : "Accept invitation"}
            </Button>
            <Button variant="outline" disabled={isBusy} onClick={() => answer(false)}>
              Decline invitation
            </Button>
          </div>
        </AuthStep>
      )}
      {shown && "refusal" in shown.reading && (
        <Refusal
          refusal={shown.reading.refusal}
          email={shown.email}
          isSigningOut={isSigningOut}
          problem={problem}
          onSwitchAccount={switchAccount}
        />
      )}
    </LoadedContent>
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
      <AuthStep
        title="This invitation no longer works"
        description="It expired, was used or was withdrawn. Ask the person who invited you for a new one."
      >
        <Button asChild variant="outline" className="w-full">
          <Link href={PORTAL_ROUTES.home}>Go to my organization</Link>
        </Button>
      </AuthStep>
    );
  }

  return (
    <AuthStep
      title="This invitation is for another address"
      description={`You are signed in as ${email}. Sign in with the address that received the email.`}
    >
      <FormAlert message={problem} />
      <Button className="w-full" disabled={isSigningOut} onClick={onSwitchAccount}>
        {isSigningOut ? "Signing out..." : "Use another account"}
      </Button>
    </AuthStep>
  );
}
