"use client";

import { usePathname } from "next/navigation";
import { isUnderAdmin, isUnderPortal } from "@/lib/routes";
import type { AppRole } from "@pareto/types";

export interface NavState {
  isOnAdmin: boolean;
  isOnPortal: boolean;
  /**
   * Admins see an "Admin Portal" link when they are in the portal.
   * Standard users have no need for this — they never visit admin.
   */
  showAdminLink: boolean;
  /**
   * Admins see a "Portal" link when they are in the admin area.
   * Standard users are always in the portal, so no switcher is needed.
   *
   * Unified semantics (admin-switcher model): both sidebar and header dropdowns
   * only show the portal switcher for admins — the three original components had
   * inconsistent logic (sidebar: admin-only; header/mobile: standard-users-only).
   * Admin-switcher is the correct model: standard users have nothing to switch to.
   */
  showPortalLink: boolean;
}

/**
 * Single reader for navigation state across sidebar and header dropdowns.
 * Prevents the "one reader per component" scatter that existed across nav-user.tsx,
 * nav-user-menu.tsx, and nav-user-mobile.tsx.
 *
 * @see agent-os/standards/frontend/navigation-patterns — "One reader, one writer for URLs"
 */
export function useNavState(role: AppRole): NavState {
  const pathname = usePathname() ?? "";
  const isOnAdmin = isUnderAdmin(pathname);
  const isOnPortal = isUnderPortal(pathname);
  return {
    isOnAdmin,
    isOnPortal,
    showAdminLink: role === "admin" && !isOnAdmin,
    showPortalLink: role === "admin" && !isOnPortal,
  };
}
