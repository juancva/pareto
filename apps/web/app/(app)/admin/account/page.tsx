import type { Metadata } from "next";
import { AccountSettingsView } from "@/components/account/account-settings-view";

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
