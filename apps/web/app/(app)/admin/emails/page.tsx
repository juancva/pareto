import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { EmailList } from "@/components/admin/emails/email-list";
import { PageShell } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { appSettingsQueryOptions, emailTemplatesQueryOptions } from "@repo/hooks";

const DESCRIPTION = "Edit the emails that the app sends, and choose if new users get Welcome.";

export const metadata: Metadata = { title: "Emails", description: DESCRIPTION };

export default async function AdminEmailsPage() {
  await requireRole("admin");

  const queryClient = getQueryClient();
  const supabase = await createClient();
  await Promise.all([
    queryClient.prefetchQuery(emailTemplatesQueryOptions(supabase)),
    queryClient.prefetchQuery(appSettingsQueryOptions(supabase)),
  ]);

  return (
    <PageShell title="Emails" description={DESCRIPTION}>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <EmailList />
      </HydrationBoundary>
    </PageShell>
  );
}
