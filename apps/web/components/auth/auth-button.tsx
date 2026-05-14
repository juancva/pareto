import { cache } from "react";
import Link from "next/link";
import type { UserProfile } from "@pareto/types";
import type { AppRole } from "@pareto/types";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@pareto/db/storage";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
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

  const { data: profile, error: profileError } = await supabase.rpc("get_my_profile");
  if (profileError) {
    void logError("auth/auth-button", profileError.message, {
      code: profileError.code,
      user_id: claims.sub,
    });
  }
  const typedProfile = profile as UserProfile | null;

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
