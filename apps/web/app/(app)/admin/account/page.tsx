import type { Metadata } from "next";
import { AccountSettingsView } from "@/components/account/account-settings-view";

/**
 * Admin twin of the area-relative Account route (portal twin: portal/account/page.tsx).
 * Both render the same AccountSettingsView so the user stays in their current shell
 * (portal vs admin); only metadata differs. Do NOT merge the twins: which one a nav
 * link targets is resolved once in useNavState (accountUrl), never inlined here.
 * This twin inherits the admin layout's requireRole("admin") gate automatically.
 * Pattern: agent-os/standards/frontend/navigation-patterns.md (Pattern 5).
 */
export const metadata: Metadata = {
  title: "Account",
  description:
    "Manage your account: update your profile, security settings, and appearance preferences without leaving the admin area.",
  openGraph: {
    title: "Account",
    description:
      "Manage your account: update your profile, security settings, and appearance preferences without leaving the admin area.",
  },
};

export default function AdminAccountPage() {
  return <AccountSettingsView />;
}
