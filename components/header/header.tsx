import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { UserMenu } from "@/components/header/user-menu";
import { MobileNav } from "@/components/header/mobile-nav";
import { createClient } from "@/lib/supabase/server";
import {
  extractUserInfo,
  getInitials,
  getDisplayName,
} from "@/lib/utils/user";

/** Shared header: auth-aware with responsive mobile drawer. */
export async function Header() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  let userData: {
    email: string;
    initials: string;
    displayName: string;
    avatarUrl: string | null;
  } | null = null;

  if (claims) {
    const info = extractUserInfo(claims as Record<string, unknown>);
    userData = {
      email: info.email ?? "",
      initials: getInitials(info),
      displayName: getDisplayName(info),
      avatarUrl: info.avatarUrl,
    };
  }

  return (
    <header className="w-full border-b border-b-foreground/10">
      <div className="w-full max-w-5xl mx-auto flex justify-between items-center h-16 px-5">
        <Link href="/" className="font-semibold text-sm">
          Next.js Supabase Starter
        </Link>

        {/* Desktop nav */}
        <div className="hidden md:flex items-center gap-2">
          <ThemeSwitcher />
          {userData ? (
            <UserMenu
              email={userData.email}
              initials={userData.initials}
              displayName={userData.displayName}
              avatarUrl={userData.avatarUrl}
            />
          ) : (
            <div className="flex gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href="/auth/login">Sign in</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/auth/sign-up">Sign up</Link>
              </Button>
            </div>
          )}
        </div>

        {/* Mobile nav */}
        <div className="md:hidden flex items-center gap-1">
          <ThemeSwitcher />
          <MobileNav user={userData} />
        </div>
      </div>
    </header>
  );
}
