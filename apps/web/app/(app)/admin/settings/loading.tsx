"use client";

import { usePathname } from "next/navigation";

import { LegalEditorSkeleton } from "@/components/admin/settings-tabs/legal-tab";
import { CardSkeleton } from "@/components/card-skeleton";
import { PageShell } from "@/components/page-shell";
import { RouteTabs } from "@/components/route-tabs";
import { SETTINGS_PAGE } from "@/lib/pages";
import { ADMIN_ROUTES, ADMIN_SETTINGS_TAB_LABELS } from "@/lib/routes";

export default function Loading() {
  const isLegal = usePathname().startsWith(`${ADMIN_ROUTES.settings}/legal`);
  return (
    <PageShell {...SETTINGS_PAGE}>
      <RouteTabs
        aria-label="Admin settings"
        labels={ADMIN_SETTINGS_TAB_LABELS}
        activeTab={isLegal ? "legal" : "general"}
        basePath={ADMIN_ROUTES.settings}
      >
        {isLegal ? <LegalEditorSkeleton label="Loading page" /> : <CardSkeleton />}
      </RouteTabs>
    </PageShell>
  );
}
