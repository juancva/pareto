import type { Metadata } from "next";
import { AdminSettingsTabs } from "@/components/admin/admin-settings-tabs";
import { PageShell } from "@/components/page-shell";
import { createClient } from "@/lib/supabase/server";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { mapLegalPages, type LegalPageRaw } from "@pareto/hooks";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const supabase = await createClient();
  const [{ data: legalData }, { appName }] = await Promise.all([
    supabase.rpc("get_all_legal_pages"),
    getPublicAppSettings(),
  ]);

  // get_all_legal_pages returns snake_case rows. Map to the camel-cased DTO
  // BEFORE seeding React Query, otherwise the cached initialData mismatches the
  // shape the queryFn produces on refetch and the editor reads undefined fields
  // (blank content, "Not yet saved") even though the rows exist.
  const initialLegalPages = mapLegalPages(legalData as LegalPageRaw[] | null);

  return (
    <PageShell title="Settings" description="Manage notifications and legal pages.">
      <AdminSettingsTabs initialLegalPages={initialLegalPages} initialAppName={appName} />
    </PageShell>
  );
}
