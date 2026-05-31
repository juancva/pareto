import type { Metadata } from "next";
import { AccountSettingsView } from "@/components/account/account-settings-view";

export const metadata: Metadata = {
  title: "Profile",
  description:
    "Manage your profile, security, and account settings without leaving the admin area of the application.",
  openGraph: {
    title: "Profile",
    description:
      "Manage your profile, security, and account settings without leaving the admin area of the application.",
  },
};

export default function AdminProfilePage() {
  return <AccountSettingsView />;
}
