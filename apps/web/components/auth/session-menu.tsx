"use client";

import { useProfile } from "@repo/hooks";
import { LoggedOutLinks } from "@/components/auth/logged-out-links";
import { NavUserMenu } from "@/components/auth/nav-user-menu";
import { useLostAccess } from "@/lib/hooks/use-lost-access";

const NAMELESS_USER = { firstName: null, lastName: null, avatarUrl: null };

export function SessionMenu({ email }: { email: string }) {
  const { data: profile } = useProfile();
  if (useLostAccess()) return <LoggedOutLinks as="a" />;

  return (
    <NavUserMenu
      user={profile ?? { ...NAMELESS_USER, email }}
      role={profile?.appRole ?? "standard"}
    />
  );
}
