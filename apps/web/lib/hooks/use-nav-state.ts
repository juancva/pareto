"use client";

import { usePathname } from "next/navigation";
import {
  ADMIN_ROUTES,
  PORTAL_ROUTES,
  DEFAULT_ACCOUNT_TAB,
  isUnderAdmin,
  isUnderPortal,
} from "@/lib/routes";
import type { AppRole } from "@repo/types";

export interface NavState {
  isOnAdmin: boolean;
  isOnPortal: boolean;
  /**
   * "Admin Portal" link: shown when the user is an admin AND not currently in the
   * admin area. Standard users never see it (they cannot enter admin).
   */
  showAdminLink: boolean;
  /**
   * "Portal" link: shown to STANDARD users who are NOT currently in the portal. The
   * portal is the standard user's app home, so the link means "the way into / back to
   * the portal": a standard user on a neutral page (marketing, legal) uses it to ENTER
   * the app. Hidden once they are inside the portal (nowhere to switch to).
   *
   * Admins NEVER see this link. The portal route is for standard users; an admin's
   * home area is the admin portal, and they enter / switch via `showAdminLink`. Showing
   * an admin a "Portal" entry sent them into the standard-user area, which is wrong.
   *
   * Caveat for future edits: do NOT hide this from standard users. An earlier
   * "admin-switcher" unification did exactly that and removed the only "enter the app"
   * affordance from the logged-in marketing header. Gate on `role === "admin"` only.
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
 * @see .claude/skills/project-standards/reference/frontend-ui.md — "One reader, one writer for URLs"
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
    showPortalLink: !isOnPortal && role !== "admin",
    accountUrl: inAdminArea
      ? `${ADMIN_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`
      : `${PORTAL_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`,
    dashboardUrl: inAdminArea ? ADMIN_ROUTES.dashboard : PORTAL_ROUTES.dashboard,
  };
}
