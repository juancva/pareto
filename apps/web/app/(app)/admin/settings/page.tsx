import type { Metadata } from "next";
import { AdminSettingsTabs } from "@/components/admin/admin-settings-tabs";
import { PageShell } from "@/components/page-shell";
import { createClient } from "@/lib/supabase/server";
import type { LegalPage } from "@pareto/hooks";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const supabase = await createClient();
  const { data: legalData } = await supabase.rpc("get_all_legal_pages");

  return (
    <PageShell title="Settings" description="Manage notifications and legal pages.">
      <AdminSettingsTabs initialLegalPages={(legalData ?? []) as LegalPage[]} />
    </PageShell>
  );
}
