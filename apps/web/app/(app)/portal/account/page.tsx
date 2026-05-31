import type { Metadata } from "next";
import { AccountSettingsView } from "@/components/account/account-settings-view";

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
