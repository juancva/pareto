import { PORTAL_ROUTES } from "@/lib/routes";

export const LAST_ORGANIZATION_COOKIE = "last_organization";
const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

export function rememberLastOrganization(organizationId: string) {
  document.cookie = `${LAST_ORGANIZATION_COOKIE}=${organizationId}; path=${PORTAL_ROUTES.home}; max-age=${ONE_YEAR_IN_SECONDS}; samesite=lax`;
}
