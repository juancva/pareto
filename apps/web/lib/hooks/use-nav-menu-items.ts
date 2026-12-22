"use client";

import { ShieldIcon, LayoutDashboardIcon, UserIcon, LogOutIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AppRole } from "@repo/types";
import { ADMIN_ROUTES, AUTH_ROUTES, PORTAL_ROUTES } from "@/lib/routes";
import { useNavState } from "@/lib/hooks/use-nav-state";

export interface NavMenuItem {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  danger?: boolean;
}

export function useNavMenuItems(role: AppRole): NavMenuItem[][] {
  const { showAdminLink, showPortalLink, accountUrl } = useNavState(role);

  const navigation: NavMenuItem[] = [];
  if (showAdminLink) {
    navigation.push({
      key: "admin-portal",
      label: "Admin Portal",
      href: ADMIN_ROUTES.users,
      icon: ShieldIcon,
    });
  }
  if (showPortalLink) {
    navigation.push({
      key: "portal",
      label: "Portal",
      href: PORTAL_ROUTES.dashboard,
      icon: LayoutDashboardIcon,
    });
  }
  navigation.push({
    key: "account",
    label: "Account",
    href: accountUrl,
    icon: UserIcon,
  });

  const session: NavMenuItem[] = [
    {
      key: "logout",
      label: "Log out",
      href: AUTH_ROUTES.logout,
      icon: LogOutIcon,
      danger: true,
    },
  ];

  return [navigation, session];
}
