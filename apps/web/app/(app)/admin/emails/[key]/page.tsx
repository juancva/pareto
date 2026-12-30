import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { EmailEditor } from "@/components/admin/emails/email-editor";
import { requireRole } from "@/lib/auth/guards";
import { emailInUse, isEmailKey } from "@/lib/emails/email-templates";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { emailTemplatesQueryOptions } from "@repo/hooks";

interface PageProps {
  params: Promise<{ key: string }>;
}

async function prefetchEmails() {
  const queryClient = getQueryClient();
  const emails = emailTemplatesQueryOptions(await createClient());
  await queryClient.prefetchQuery(emails);
  return { queryClient, emails };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await requireRole("admin");

  const { key } = await params;
  if (!isEmailKey(key)) return { title: "Emails" };
  const { queryClient, emails } = await prefetchEmails();
  const saved = queryClient.getQueryData(emails.queryKey) ?? [];
  return { title: `Emails – ${emailInUse(key, saved).written.name}` };
}

export default async function AdminEmailPage({ params }: PageProps) {
  await requireRole("admin");

  const { key } = await params;
  if (!isEmailKey(key)) notFound();

  const { queryClient } = await prefetchEmails();

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <EmailEditor emailKey={key} />
    </HydrationBoundary>
  );
}
