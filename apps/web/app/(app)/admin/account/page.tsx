import type { Metadata } from "next";
import { AccountSettingsView } from "@/components/account/account-settings-view";

export const metadata: Metadata = { title: "Account" };

export default function AdminAccountPage() {
  return <AccountSettingsView />;
}
