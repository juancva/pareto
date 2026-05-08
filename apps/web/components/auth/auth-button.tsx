import Link from "next/link";
import type { UserProfile } from "@pareto/types";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { NavUserMenu } from "@/components/auth/nav-user-menu";
import { NavUserMobile } from "@/components/auth/nav-user-mobile";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { logError } from "@/lib/logging";

export async function AuthButton() {
  const supabase = await createClient();

  // getClaims() is JWT-only — no network round-trip
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  if (!user) {
    return (
      <>
        <div className="hidden items-center gap-2 lg:flex">
          <ThemeSwitcher />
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

  // RPC-first: use canonical get_my_profile() instead of direct table access
  const { data: profile, error: profileError } = await supabase.rpc("get_my_profile");
  if (profileError) {
    void logError("auth/auth-button", profileError.message, {
      code: profileError.code,
      user_id: user.sub,
    });
  }
  const typedProfile = profile as UserProfile | null;

  const userProps = {
    firstName: typedProfile?.first_name ?? null,
    lastName: typedProfile?.last_name ?? null,
    email: user.email ?? "",
    avatarUrl: typedProfile?.avatar_url ?? null,
  };
  const role = typedProfile?.app_role ?? "standard";

  return (
    <>
      <NavUserMenu user={userProps} role={role} className="hidden lg:flex" />
      <NavUserMobile user={userProps} role={role} className="lg:hidden" />
    </>
  );
}
