import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { EmailList } from "@/components/admin/emails/email-list";
import { PageShell } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { EMAILS_PAGE } from "@/lib/pages";
import { appSettingsQueryOptions, emailTemplatesQueryOptions } from "@repo/hooks";

export const metadata: Metadata = EMAILS_PAGE;

export default async function AdminEmailsPage() {
  await requireRole("admin");

  const queryClient = getQueryClient();
  const supabase = await createClient();
  await Promise.all([
    queryClient.prefetchQuery(emailTemplatesQueryOptions(supabase)),
    queryClient.prefetchQuery(appSettingsQueryOptions(supabase)),
  ]);

  return (
    <PageShell {...EMAILS_PAGE}>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <EmailList />
      </HydrationBoundary>
    </PageShell>
  );
}
