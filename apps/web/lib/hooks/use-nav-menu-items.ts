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
  /** Marks the item as destructive (Log out). Consumers style it accordingly. */
  danger?: boolean;
}

/**
 * SSoT for user-menu content across three surfaces:
 *   - Sidebar footer (NavUser, AppSidebar) via SidebarMenuButton trigger + DropdownMenu
 *   - Header (SiteHeader → NavUserMenu) via <button> trigger + DropdownMenu
 *   - Mobile sheet (Navbar2 → NavUserMobile) via Accordion trigger (no DropdownMenu)
 *
 * Returns exactly 2 sections — always, no filter needed:
 *   [0] navigation: area switchers (Admin Portal and/or Portal, role/route-dependent)
 *       followed by Account (always present, area-relative URL from useNavState)
 *   [1] session:    [Log out] (always, danger: true)
 *
 * The 2-section structure produces exactly 2 dividers across all surfaces:
 *   (1) hard-coded separator after the profile label in each surface's shell
 *   (2) NavUserDropdownItems renders <DropdownMenuSeparator> before section[1]
 * To change items or divider placement: edit THIS file. Do not touch the three surfaces.
 *
 * No route container is needed here — this is a shared content module, not a route.
 *
 * @see .claude/skills/project-standards/reference/frontend-ui.md — Pattern 6
 */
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
