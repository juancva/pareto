"use client";

import { useProfile } from "@repo/hooks";
import { NavUserMenu } from "@/components/auth/nav-user-menu";
import { profileToNavUserBase } from "@/components/auth/nav-user-profile";

interface SessionMenuProps {
  email: string;
  className?: string;
  compact?: boolean;
}

const NAMELESS_USER = { firstName: null, lastName: null, avatarUrl: null };

export function SessionMenu({ email, className, compact }: SessionMenuProps) {
  const { data: profile } = useProfile();
  const user = profile ? profileToNavUserBase(profile) : NAMELESS_USER;

  return (
    <NavUserMenu
      user={{ ...user, email }}
      role={profile?.appRole ?? "standard"}
      className={className}
      compact={compact}
    />
  );
}
