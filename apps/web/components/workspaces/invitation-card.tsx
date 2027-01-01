"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { errorText } from "@repo/db/errors";
import {
  useAnswerInvitation,
  useMyInvitation,
  useProfile,
  type InvitationReading,
  type MyInvitation,
} from "@repo/hooks";
import type { AppRole, WorkspaceRole } from "@repo/types/auth";

import { AuthStep } from "@/components/auth/auth-step";
import { FormAlert } from "@/components/form-alert";
import { LoadedContent } from "@/components/loaded-content";
import { Button } from "@/components/ui/button";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { performLogout } from "@/lib/auth/logout";
import { homeOfRole } from "@/lib/auth/resolve-destination";
import { useHasPassed } from "@/lib/hooks/use-is-usable";
import { brand } from "@/lib/brand";
import { rememberLastWorkspace } from "@/lib/workspaces/last-visited";
import { invitationPath, PORTAL_ROUTES } from "@/lib/routes";

const ROLE_OFFERED: Record<WorkspaceRole, string> = {
  owner: "an owner",
  admin: "an admin",
  member: "a member",
};

const APP_ROLE_OFFERED: Record<AppRole, string> = {
  admin: "an Admin",
  standard: "a Standard user",
};

const offerOf = (invitation: MyInvitation) =>
  invitation.kind === "app"
    ? { place: brand.appName, role: APP_ROLE_OFFERED[invitation.appRole] }
    : { place: invitation.workspaceName, role: ROLE_OFFERED[invitation.workspaceRole] };

function homeAfter(reading: InvitationReading, accepted: boolean, currentRole: AppRole): string {
  if (!("invitation" in reading) || reading.invitation.kind !== "app") return PORTAL_ROUTES.home;
  return homeOfRole(
    accepted && currentRole === "standard" ? reading.invitation.appRole : currentRole,
  );
}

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
    window.location.replace(authPageHref("/login", invitationPath(code)));
  };

  return { isSigningOut, problem, switchAccount };
}

const EXPIRED: InvitationReading = { refusal: "invitation_closed" };

function useInvitation(code: string, { isPaused }: { isPaused: boolean }) {
  const invitation = useMyInvitation(code, { enabled: !isPaused });
  const profile = useProfile();
  const answer = invitation.data;
  const isExpired = useHasPassed(
    answer && "invitation" in answer ? answer.invitation.expiresAt : undefined,
  );
  const reading = isExpired ? EXPIRED : answer;
  const person = profile.data;

  return {
    data: reading && person ? { reading, ...person } : undefined,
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
  const invitation = shown && "invitation" in shown.reading ? shown.reading.invitation : undefined;
  const offer = invitation && offerOf(invitation);

  const answer = (accept: boolean) => {
    if (!query.data) return;
    const { reading, appRole } = query.data;
    setAnswered(query.data);
    mutate(
      { code, accept },
      {
        onSuccess: (publicId) => {
          if (publicId) rememberLastWorkspace(publicId);
          router.replace(homeAfter(reading, accept, appRole));
        },
      },
    );
  };

  return (
    <LoadedContent name="this invitation" query={query}>
      {shown && offer && (
        <AuthStep
          title={`Join ${offer.place}`}
          description={`${invitation.invitedBy} invited you to be ${offer.role}. You are logged in as ${shown.email}.`}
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
          <Link href={PORTAL_ROUTES.home}>Go to the app</Link>
        </Button>
      </AuthStep>
    );
  }

  return (
    <AuthStep
      title="This invitation is for another address"
      description={`You are logged in as ${email}. Log in with the address that received the email.`}
    >
      <FormAlert message={problem} />
      <Button className="w-full" disabled={isSigningOut} onClick={onSwitchAccount}>
        {isSigningOut ? "Logging out..." : "Use another account"}
      </Button>
    </AuthStep>
  );
}
