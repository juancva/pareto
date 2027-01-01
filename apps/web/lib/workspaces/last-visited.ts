import { PORTAL_ROUTES } from "@/lib/routes";

export const LAST_WORKSPACE_COOKIE = "last_workspace";
const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

export function rememberLastWorkspace(publicId: string) {
  document.cookie = `${LAST_WORKSPACE_COOKIE}=${publicId}; path=${PORTAL_ROUTES.home}; max-age=${ONE_YEAR_IN_SECONDS}; samesite=lax`;
}
