import { createClient as createIsolatedClient, type Session } from "@supabase/supabase-js";
import { createClient } from "@repo/db";
import type { Database } from "@repo/types";
import { type ActionResult, unwrapAction } from "@/lib/actions/types";
import { leaveAsAnotherUser } from "@/lib/auth/leave-as-another-user";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { env } from "@/lib/env";
import { reportHiddenFailure } from "@/lib/errors/report-failure";
import type { TestUser } from "./test-users";

type SignInOutcome = "signed-in" | "deactivated";

async function requestOneTimeToken({ id }: TestUser): Promise<string> {
  const response = await fetch("/api/test-user-sign-in", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
  if (response.status === 404) throw new Error("This site does not sign in test users");
  const result: ActionResult<{ token_hash: string }> = await response.json();
  return unwrapAction(result).token_hash;
}

function createClientApartFromTheOpenSession() {
  return createIsolatedClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        storageKey: "test-user-sign-in",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}

async function handOver(session: Session): Promise<void> {
  const { error } = await createClient().auth.setSession(session);
  if (error) throw error;
}

export async function signInAsTestUser(user: TestUser, address: string): Promise<SignInOutcome> {
  const token_hash = await requestOneTimeToken(user);
  const apart = createClientApartFromTheOpenSession();
  const { data, error } = await apart.auth.verifyOtp({ type: "recovery", token_hash });
  if (error) throw error;
  if (!data.session) throw new Error("Supabase redeemed the token without a session");

  const result = await loadMyProfile(apart);
  if (result.ok && result.profile.is_active) {
    const { session } = data;
    await leaveAsAnotherUser(() => handOver(session), address);
    return "signed-in";
  }

  const { error: stayedOpen } = await apart.auth.signOut({ scope: "local" });
  if (stayedOpen) reportHiddenFailure("dev-toolbar.refused-session", stayedOpen);
  if (!result.ok) throw result.error;
  return "deactivated";
}
