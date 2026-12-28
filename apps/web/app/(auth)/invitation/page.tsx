import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { myInvitationQueryOptions } from "@repo/hooks";

import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { InvitationCard } from "@/components/organizations/invitation-card";
import { PublicIdOutputProvider } from "@/components/providers/public-id-output-provider";
import { requireActiveUser } from "@/lib/auth/guards";
import { failPage } from "@/lib/errors/fail-page";
import { getQueryClient } from "@/lib/get-query-client";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Invitation" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { profile } = await requireActiveUser();
  const { token } = await searchParams;
  const code = typeof token === "string" ? token : "";

  const { publicIdOutput } = await getPublicAppSettings();
  const queryClient = getQueryClient();
  try {
    await queryClient.fetchQuery(myInvitationQueryOptions(await createClient(), code));
  } catch (error) {
    throw failPage("invitation", error);
  }

  return (
    <AuthSplitLayout>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <PublicIdOutputProvider value={publicIdOutput}>
          <InvitationCard code={code} email={profile.email} />
        </PublicIdOutputProvider>
      </HydrationBoundary>
    </AuthSplitLayout>
  );
}
