import { HydrationBoundary, dehydrate, type DehydratedState } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/server";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { seedMyProfile } from "@/lib/auth/profile-cache";
import { getQueryClient } from "@/lib/get-query-client";
import { LoggedOutLinks } from "@/components/auth/logged-out-links";
import { SessionMenu } from "@/components/auth/session-menu";
import { logFailure } from "@/lib/errors/log-failure";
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
  if (!result.ok && SESSION_ENDED.has(toAppError(result.error).code)) return null;
  if (result.ok && !result.profile.is_active) return null;
  if (!result.ok) logFailure("auth/auth-button", result.error, { user_id: claims.sub });

  const queryClient = getQueryClient();
  if (result.ok) await seedMyProfile(queryClient, result.profile);
  return {
    email: claims.email ?? "",
    profileState: result.ok ? dehydrate(queryClient) : null,
  };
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
