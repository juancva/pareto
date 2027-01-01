import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { EmailEditor } from "@/components/admin/emails/email-editor";
import { requireRole } from "@/lib/auth/guards";
import { isEmailKey } from "@/lib/emails/email-templates";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { emailTemplatesQueryOptions } from "@repo/hooks";

export const metadata: Metadata = { title: "Emails" };

interface PageProps {
  params: Promise<{ key: string }>;
}

export default async function AdminEmailPage({ params }: PageProps) {
  await requireRole("admin");

  const { key } = await params;
  if (!isEmailKey(key)) notFound();

  const queryClient = getQueryClient();
  await queryClient.prefetchQuery(emailTemplatesQueryOptions(await createClient()));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <EmailEditor emailKey={key} />
    </HydrationBoundary>
  );
}
