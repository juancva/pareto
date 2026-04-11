import { redirect } from "next/navigation";
import { PORTAL_ROUTES } from "@/lib/routes";

/**
 * Admin account page — redirects to the shared portal account page.
 * Personal account settings are universal across roles.
 */
export default function AdminAccountPage() {
  redirect(PORTAL_ROUTES.account);
}
