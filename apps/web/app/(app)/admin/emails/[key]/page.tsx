import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { EmailEditor } from "@/components/admin/emails/email-editor";
import { PageShell } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/guards";
import { emailTemplate, isEmailKey } from "@/lib/emails/email-templates";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { emailTemplatesQueryOptions } from "@repo/hooks";

interface PageProps {
  params: Promise<{ key: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { key } = await params;
  return { title: isEmailKey(key) ? `Emails – ${emailTemplate(key).name}` : "Emails" };
}

export default async function AdminEmailPage({ params }: PageProps) {
  await requireRole("admin");

  const { key } = await params;
  if (!isEmailKey(key)) notFound();

  const queryClient = getQueryClient();
  await queryClient.prefetchQuery(emailTemplatesQueryOptions(await createClient()));
  const { name, trigger } = emailTemplate(key);

  return (
    <PageShell title={name} description={`${trigger}.`}>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <EmailEditor emailKey={key} />
      </HydrationBoundary>
    </PageShell>
  );
}
