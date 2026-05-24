import type { Metadata } from "next";
import { AccountSettingsView } from "@/components/account/account-settings-view";

export const metadata: Metadata = {
  title: "Account",
  description:
    "Manage your profile, email address, password, active sessions, and account preferences all in one place.",
  openGraph: {
    title: "Account",
    description:
      "Manage your profile, email address, password, active sessions, and account preferences all in one place.",
  },
};

export default function AccountPage() {
  return <AccountSettingsView />;
}
