import { cache } from "react";
import Link from "next/link";
import { HydrationBoundary, type DehydratedState } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { dehydratedProfileState } from "@/lib/auth/profile-cache";
import { SessionMenu } from "@/components/auth/session-menu";
import { logError } from "@/lib/logging";

interface AuthSession {
  email: string;
  profileState: DehydratedState | null;
}

const getAuthSession = cache(async (): Promise<AuthSession | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return null;

  const result = await loadMyProfile(supabase);
  if (!result.ok && result.reason === "rpc_failed") {
    void logError("auth/auth-button", result.detail?.message ?? result.reason, {
      code: result.detail?.code,
      user_id: claims.sub,
    });
  }

  return {
    email: claims.email ?? "",
    profileState: result.ok ? await dehydratedProfileState(result.profile) : null,
  };
});

export async function AuthButton() {
  const session = await getAuthSession();

  if (!session) {
    return (
      <>
        <div className="hidden items-center gap-2 lg:flex">
          <Button asChild size="sm" variant="outline">
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/sign-up">Sign up</Link>
          </Button>
        </div>
        <div className="flex flex-col gap-3 lg:hidden">
          <Button asChild className="min-h-11 w-full" variant="outline">
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild className="min-h-11 w-full">
            <Link href="/sign-up">Sign up</Link>
          </Button>
        </div>
      </>
    );
  }

  return (
    <HydrationBoundary state={session.profileState}>
      <SessionMenu email={session.email} className="hidden lg:flex" />
    </HydrationBoundary>
  );
}

export async function AuthButtonCompact() {
  const session = await getAuthSession();
  if (!session) {
    return (
      <div className="flex items-center gap-2">
        <Button asChild size="sm" variant="outline">
          <Link href="/login">Log in</Link>
        </Button>
        <Button asChild size="sm">
          <Link href="/sign-up">Sign up</Link>
        </Button>
      </div>
    );
  }
  return (
    <HydrationBoundary state={session.profileState}>
      <SessionMenu email={session.email} compact />
    </HydrationBoundary>
  );
}
