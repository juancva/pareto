import Link from "next/link";
import type { AppRole } from "@blueprint/types";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { NavUserMenu } from "@/components/auth/nav-user-menu";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { logError } from "@/lib/logging";

export async function AuthButton() {
  const supabase = await createClient();

  // getClaims() is JWT-only — no network round-trip
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <ThemeSwitcher />
        <Button asChild size="sm" variant={"outline"}>
          <Link href="/login">Log in</Link>
        </Button>
        <Button asChild size="sm" variant={"default"}>
          <Link href="/sign-up">Sign up</Link>
        </Button>
      </div>
    );
  }

  // RPC-first: use canonical get_my_profile() instead of direct table access
  const { data: profile, error: profileError } = await supabase.rpc("get_my_profile");
  if (profileError) {
    void logError("auth/auth-button", profileError.message, { code: profileError.code });
  }
  const typedProfile = profile as {
    first_name: string | null;
    last_name: string | null;
    avatar_url: string | null;
    app_role: AppRole;
  } | null;

  return (
    <NavUserMenu
      user={{
        firstName: typedProfile?.first_name ?? null,
        lastName: typedProfile?.last_name ?? null,
        email: user.email ?? "",
        avatarUrl: typedProfile?.avatar_url ?? null,
      }}
      role={typedProfile?.app_role ?? "standard"}
    />
  );
}
