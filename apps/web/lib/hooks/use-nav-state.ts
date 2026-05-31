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
   * Area-relative URL for the user's own profile. Resolves to the admin twin when
   * the user is in the admin shell, the portal twin otherwise, so clicking Profile
   * never bounces an admin out of the admin area. Same page either way.
   */
  profileUrl: string;
  /** Area-relative URL for the dashboard home (admin vs portal twin). */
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
  return {
    isOnAdmin,
    isOnPortal,
    showAdminLink: role === "admin" && !isOnAdmin,
    showPortalLink: role === "admin" && !isOnPortal,
    profileUrl: isOnAdmin ? ADMIN_ROUTES.profile : PORTAL_ROUTES.profile,
    dashboardUrl: isOnAdmin ? ADMIN_ROUTES.dashboard : PORTAL_ROUTES.dashboard,
  };
}
