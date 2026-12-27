"use client";

import { usePathname } from "next/navigation";
import {
  ADMIN_ROUTES,
  PORTAL_ROUTES,
  DEFAULT_ACCOUNT_TAB,
  isUnderAdmin,
  isUnderPortal,
  openOrganizationRoot,
} from "@/lib/routes";
import type { AppRole } from "@repo/types";

export interface NavState {
  isOnAdmin: boolean;
  isOnPortal: boolean;
  showAdminLink: boolean;
  showPortalLink: boolean;
  accountUrl: string;
  dashboardUrl: string;
}

export function useNavState(role: AppRole): NavState {
  const pathname = usePathname() ?? "";
  const isOnAdmin = isUnderAdmin(pathname);
  const isOnPortal = isUnderPortal(pathname);

  const inAdminArea = isOnAdmin || (!isOnPortal && role === "admin");

  return {
    isOnAdmin,
    isOnPortal,
    showAdminLink: role === "admin" && !isOnAdmin,
    showPortalLink: !isOnPortal && role !== "admin",
    accountUrl: inAdminArea
      ? `${ADMIN_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`
      : `${PORTAL_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`,
    dashboardUrl: inAdminArea
      ? ADMIN_ROUTES.dashboard
      : (openOrganizationRoot(pathname) ?? PORTAL_ROUTES.home),
  };
}
