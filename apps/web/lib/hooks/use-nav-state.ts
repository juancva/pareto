"use client";

import { usePathname } from "next/navigation";
import { ADMIN_ROUTES, PORTAL_ROUTES, isUnderAdmin, isUnderPortal } from "@/lib/routes";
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
  /**
   * Area-relative URL for the user's own account (profile, security, appearance).
   * Resolves to the area the user is currently in (admin vs portal shell) so clicking
   * Account never bounces them out. On a neutral page (marketing, legal) with no current
   * area, falls back to the user's home area by role: admins land in admin, everyone
   * else in the portal. Same page (AccountSettingsView) either way.
   */
  accountUrl: string;
  /** Area-relative URL for the dashboard home (same resolution as accountUrl). */
  dashboardUrl: string;
}

/**
 * Single reader for navigation state across sidebar and header dropdowns. Owns both
 * the switcher visibility AND the area-relative URL resolution (admin vs portal twin),
 * so every nav surface resolves "stay in my current area" in exactly one place.
 * Prevents the "one reader per component" scatter that existed across nav-user.tsx,
 * nav-user-menu.tsx, and nav-user-mobile.tsx.
 *
 * @see agent-os/standards/frontend/navigation-patterns — "One reader, one writer for URLs"
 */
export function useNavState(role: AppRole): NavState {
  const pathname = usePathname() ?? "";
  const isOnAdmin = isUnderAdmin(pathname);
  const isOnPortal = isUnderPortal(pathname);

  // Resolve the target area: the area the user is currently in, or (on a neutral
  // page that is neither) the user's home area by role.
  const inAdminArea = isOnAdmin || (!isOnPortal && role === "admin");

  return {
    isOnAdmin,
    isOnPortal,
    showAdminLink: role === "admin" && !isOnAdmin,
    showPortalLink: role === "admin" && !isOnPortal,
    accountUrl: inAdminArea ? ADMIN_ROUTES.account : PORTAL_ROUTES.account,
    dashboardUrl: inAdminArea ? ADMIN_ROUTES.dashboard : PORTAL_ROUTES.dashboard,
  };
}
