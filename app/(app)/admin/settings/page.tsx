import type { Metadata } from "next";
import { Separator } from "@/components/ui/separator";
import { AdminSettingsTabs } from "@/components/admin/admin-settings-tabs";

export const metadata: Metadata = { title: "Settings" };

export default function AdminSettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-1">
          Configure application settings, security, and notifications.
        </p>
      </div>

      <Separator />

      <AdminSettingsTabs />
    </div>
  );
}
