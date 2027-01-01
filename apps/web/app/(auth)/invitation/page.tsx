import type { Metadata } from "next";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { myInvitationQueryOptions, profileKeys, toProfile } from "@repo/hooks";

import { SignedOutInvitation } from "@/components/auth/signed-out-invitation";
import { DeactivationGuard } from "@/components/deactivation-guard";
import { InvitationCard } from "@/components/workspaces/invitation-card";
import { requireActiveUserEvenUnnamed } from "@/lib/auth/guards";
import { failPage } from "@/lib/errors/fail-page";
import { defaultQueryOptions } from "@/lib/query-defaults";
import { createClient } from "@/lib/supabase/server";
import { isOutage } from "../../../../../supabase/functions/_shared/is-outage.ts";

export const metadata: Metadata = { title: "Invitation" };

async function hasSession(supabase: Awaited<ReturnType<typeof createClient>>): Promise<boolean> {
  const { data, error } = await supabase.auth.getClaims();
  if (error && isOutage(error)) throw failPage("invitation", error);
  return Boolean(data);
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const code = typeof token === "string" ? token : "";
  const supabase = await createClient();
  if (!(await hasSession(supabase))) return <SignedOutInvitation code={code} />;

  const { profile } = await requireActiveUserEvenUnnamed();
  const queryClientThatLogsNothing = new QueryClient({ defaultOptions: defaultQueryOptions });
  queryClientThatLogsNothing.setQueryData(profileKeys.mine(), toProfile(profile, supabase));
  try {
    await queryClientThatLogsNothing.fetchQuery(myInvitationQueryOptions(supabase, code));
  } catch (error) {
    throw failPage("invitation", error);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClientThatLogsNothing)}>
      <DeactivationGuard>
        <InvitationCard code={code} />
      </DeactivationGuard>
    </HydrationBoundary>
  );
}
