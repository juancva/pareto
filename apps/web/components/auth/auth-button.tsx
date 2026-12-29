import Link from "next/link";
import { HydrationBoundary, dehydrate, type DehydratedState } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { seedMyProfile } from "@/lib/auth/profile-cache";
import { getQueryClient } from "@/lib/get-query-client";
import { SessionMenu } from "@/components/auth/session-menu";
import { logError } from "@/lib/logging";
import { SESSION_ENDED, toAppError } from "@repo/db/errors";

interface AuthSession {
  email: string;
  profileState: DehydratedState | null;
}

async function getAuthSession(): Promise<AuthSession | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return null;

  const result = await loadMyProfile(supabase);
  if (!result.ok && SESSION_ENDED.has(toAppError(result.detail).code)) return null;
  if (!result.ok && result.reason === "rpc_failed") {
    void logError("auth/auth-button", result.detail?.message ?? result.reason, {
      code: result.detail?.code,
      user_id: claims.sub,
    });
  }

  const queryClient = getQueryClient();
  if (result.ok) await seedMyProfile(queryClient, result.profile);
  return {
    email: claims.email ?? "",
    profileState: result.ok ? dehydrate(queryClient) : null,
  };
}

function LoggedOutLinks() {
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

export async function AuthButton() {
  const session = await getAuthSession();

  if (!session) return <LoggedOutLinks />;

  return (
    <HydrationBoundary state={session.profileState}>
      <SessionMenu email={session.email} />
    </HydrationBoundary>
  );
}
