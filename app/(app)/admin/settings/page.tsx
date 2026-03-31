import type { Metadata } from "next";
import { AdminSettingsTabs } from "@/components/admin/admin-settings-tabs";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = { title: "Settings" };

export default function AdminSettingsPage() {
  return (
    <PageShell
      title="Settings"
      description="Configure application settings, security, and notifications."
    >
      <AdminSettingsTabs />
    </PageShell>
  );
}
