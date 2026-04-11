import Link from "next/link";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { NavUserMenu } from "@/components/auth/nav-user-menu";

export async function AuthButton() {
  const supabase = await createClient();

  // getClaims() is JWT-only — no network round-trip
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  if (!user) {
    return (
      <div className="flex gap-2">
        <Button asChild size="sm" variant={"outline"}>
          <Link href="/login">Log in</Link>
        </Button>
        <Button asChild size="sm" variant={"default"}>
          <Link href="/sign-up">Sign up</Link>
        </Button>
      </div>
    );
  }

  // Fetch profile to get name and avatar for the user menu
  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name, avatar_url")
    .eq("id", user.sub)
    .single();

  return (
    <NavUserMenu
      user={{
        firstName: profile?.first_name ?? null,
        lastName: profile?.last_name ?? null,
        email: user.email ?? "",
        avatarUrl: profile?.avatar_url ?? null,
      }}
    />
  );
}
