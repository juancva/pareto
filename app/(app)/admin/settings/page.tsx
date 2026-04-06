import type { Metadata } from "next";
import { AdminSettingsTabs } from "@/components/admin/admin-settings-tabs";
import { PageShell } from "@/components/page-shell";
import { createClient } from "@/lib/supabase/server";
import type { BrandSettings } from "@/types/brand-settings";
import type { LegalPage } from "@/lib/hooks/use-legal-pages";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const supabase = await createClient();
  const [{ data: brandData }, { data: legalData }] = await Promise.all([
    supabase.rpc("get_my_brand_settings"),
    supabase.rpc("get_all_legal_pages"),
  ]);

  const brandSettings: BrandSettings | null =
    (brandData as { brand_settings: BrandSettings | null } | null)?.brand_settings ?? null;

  return (
    <PageShell
      title="Settings"
      description="Configure application settings, security, and notifications."
    >
      <AdminSettingsTabs
        initialBrandSettings={brandSettings}
        initialLegalPages={(legalData ?? []) as LegalPage[]}
      />
    </PageShell>
  );
}
