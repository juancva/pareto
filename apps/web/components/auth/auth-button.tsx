import { cache } from "react";
import Link from "next/link";
import type { AppRole } from "@repo/types";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { NavUserMenu } from "@/components/auth/nav-user-menu";
import type { NavUserBase } from "@/components/auth/nav-user-profile";
import { logError } from "@/lib/logging";

interface AuthSession {
  user: NavUserBase;
  role: AppRole;
}

const getAuthSession = cache(async (): Promise<AuthSession | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return null;

  // Tolerates profile failure: renders from JWT claims with null profile fields.
  const result = await loadMyProfile(supabase);
  if (!result.ok && result.reason === "rpc_failed") {
    void logError("auth/auth-button", result.detail?.message ?? result.reason, {
      code: result.detail?.code,
      user_id: claims.sub,
    });
  }
  const typedProfile = result.ok ? result.profile : null;

  return {
    user: {
      firstName: typedProfile?.first_name ?? null,
      lastName: typedProfile?.last_name ?? null,
      email: claims.email ?? "",
      avatarUrl: typedProfile?.avatar_url
        ? getPublicStorageUrl(
            supabase,
            STORAGE_BUCKETS.AVATARS,
            typedProfile.avatar_url,
            typedProfile.updated_at,
          )
        : null,
    },
    role: typedProfile?.app_role ?? "standard",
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

  return <NavUserMenu user={session.user} role={session.role} className="hidden lg:flex" />;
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
  return <NavUserMenu user={session.user} role={session.role} compact />;
}
