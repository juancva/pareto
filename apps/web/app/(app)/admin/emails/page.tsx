import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { EmailList } from "@/components/admin/emails/email-list";
import { PageShell } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { emailTemplatesQueryOptions } from "@repo/hooks";

const DESCRIPTION = "Edit the text of the emails that the app sends.";

export const metadata: Metadata = { title: "Emails", description: DESCRIPTION };

export default async function AdminEmailsPage() {
  await requireRole("admin");

  const queryClient = getQueryClient();
  await queryClient.prefetchQuery(emailTemplatesQueryOptions(await createClient()));

  return (
    <PageShell title="Emails" description={DESCRIPTION}>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <EmailList />
      </HydrationBoundary>
    </PageShell>
  );
}
