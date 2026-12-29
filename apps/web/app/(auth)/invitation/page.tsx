import type { Metadata } from "next";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { myInvitationQueryOptions, profileKeys, toProfile } from "@repo/hooks";

import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { InvitationCard } from "@/components/organizations/invitation-card";
import { requireActiveUser } from "@/lib/auth/guards";
import { failPage } from "@/lib/errors/fail-page";
import { defaultQueryOptions } from "@/lib/query-defaults";
import { INVITATION_ROUTE } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Invitation" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const code = typeof token === "string" ? token : "";
  const { profile } = await requireActiveUser(
    `${INVITATION_ROUTE}?token=${encodeURIComponent(code)}`,
  );

  const supabase = await createClient();
  const queryClientThatLogsNothing = new QueryClient({ defaultOptions: defaultQueryOptions });
  queryClientThatLogsNothing.setQueryData(profileKeys.mine(), toProfile(profile, supabase));
  try {
    await queryClientThatLogsNothing.fetchQuery(myInvitationQueryOptions(supabase, code));
  } catch (error) {
    throw failPage("invitation", error);
  }

  return (
    <AuthSplitLayout>
      <HydrationBoundary state={dehydrate(queryClientThatLogsNothing)}>
        <InvitationCard code={code} />
      </HydrationBoundary>
    </AuthSplitLayout>
  );
}
