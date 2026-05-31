"use client";

import { usePathname } from "next/navigation";
import {
  ADMIN_ROUTES,
  PORTAL_ROUTES,
  DEFAULT_ACCOUNT_TAB,
  isUnderAdmin,
  isUnderPortal,
} from "@/lib/routes";
import type { AppRole } from "@pareto/types";

export interface NavState {
  isOnAdmin: boolean;
  isOnPortal: boolean;
  /**
   * "Admin Portal" link: shown when the user is an admin AND not currently in the
   * admin area. Standard users never see it (they cannot enter admin).
   */
  showAdminLink: boolean;
  /**
   * "Portal" link: shown whenever the user is NOT currently in the portal, for ANY
   * role. The portal is everyone's app home, so the link means "the way into / back
   * to the portal". A standard user on a neutral page (marketing, legal) uses it to
   * ENTER the app; an admin in the admin area uses it to switch back to the portal.
   * Hidden once the user is inside the portal (nowhere to switch to).
   *
   * NOTE: this is NOT admin-only. An earlier "admin-switcher" unification wrongly
   * hid it from standard users, which removed the only "enter the app" affordance
   * from the logged-in marketing header. Role gates `showAdminLink`, not this.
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
    showPortalLink: !isOnPortal,
    accountUrl: inAdminArea
      ? `${ADMIN_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`
      : `${PORTAL_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`,
    dashboardUrl: inAdminArea ? ADMIN_ROUTES.dashboard : PORTAL_ROUTES.dashboard,
  };
}
