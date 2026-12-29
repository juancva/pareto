"use client";

import { useProfile } from "@repo/hooks";
import { NavUserMenu } from "@/components/auth/nav-user-menu";
import { profileToNavUserBase } from "@/components/auth/nav-user-profile";

const NAMELESS_USER = { firstName: null, lastName: null, avatarUrl: null };

export function SessionMenu({ email }: { email: string }) {
  const { data: profile } = useProfile();

  return (
    <NavUserMenu
      user={profile ? profileToNavUserBase(profile) : { ...NAMELESS_USER, email }}
      role={profile?.appRole ?? "standard"}
    />
  );
}
