import type { Metadata } from "next";
import { AccountSettingsView } from "@/components/account/account-settings-view";

/**
 * Portal twin of the area-relative Account route (admin twin: admin/account/page.tsx).
 * Both render the same AccountSettingsView so the user stays in their current shell
 * (portal vs admin); only metadata differs. Do NOT merge the twins: which one a nav
 * link targets is resolved once in useNavState (accountUrl), never inlined here.
 * This twin inherits the (app) layout's requireActiveUser() gate automatically.
 * Pattern: agent-os/standards/frontend/navigation-patterns.md (Pattern 5).
 */
export const metadata: Metadata = {
  title: "Account",
  description:
    "Manage your account: update your profile, security settings, and appearance preferences.",
  openGraph: {
    title: "Account",
    description:
      "Manage your account: update your profile, security settings, and appearance preferences.",
  },
};

export default function AccountPage() {
  return <AccountSettingsView />;
}
