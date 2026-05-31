import type { Metadata } from "next";
import { AccountSettingsView } from "@/components/account/account-settings-view";

export const metadata: Metadata = {
  title: "Profile",
  description:
    "Update your profile information, change your password, manage notification preferences, and control your account settings.",
  openGraph: {
    title: "Profile",
    description:
      "Update your profile information, change your password, manage notification preferences, and control your account settings.",
  },
};

export default function ProfilePage() {
  return <AccountSettingsView />;
}
