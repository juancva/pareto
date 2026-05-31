"use client";

import { ShieldIcon, LayoutDashboardIcon, UserIcon, LogOutIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AppRole } from "@pareto/types";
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
 * Single source of truth for the user menu items, consumed by all three nav
 * surfaces: sidebar dropdown (NavUser), header dropdown (NavUserMenu), and
 * mobile accordion (NavUserMobile).
 *
 * Returns sections as NavMenuItem[][]:
 *   - Section 0: area switchers (Admin Portal, Portal) — omitted when empty
 *   - Section 1: [Account] — always present
 *   - Section 2: [Log out] — always present
 *
 * Empty sections are filtered out so consumers never render orphan separators.
 */
export function useNavMenuItems(role: AppRole): NavMenuItem[][] {
  const { showAdminLink, showPortalLink, accountUrl } = useNavState(role);

  const switchers: NavMenuItem[] = [];
  if (showAdminLink) {
    switchers.push({
      key: "admin-portal",
      label: "Admin Portal",
      href: ADMIN_ROUTES.users,
      icon: ShieldIcon,
    });
  }
  if (showPortalLink) {
    switchers.push({
      key: "portal",
      label: "Portal",
      href: PORTAL_ROUTES.dashboard,
      icon: LayoutDashboardIcon,
    });
  }

  const account: NavMenuItem[] = [
    {
      key: "account",
      label: "Account",
      href: accountUrl,
      icon: UserIcon,
    },
  ];

  const session: NavMenuItem[] = [
    {
      key: "logout",
      label: "Log out",
      href: AUTH_ROUTES.logout,
      icon: LogOutIcon,
      danger: true,
    },
  ];

  return [switchers, account, session].filter((section) => section.length > 0);
}
