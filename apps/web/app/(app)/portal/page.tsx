import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { myOrganizationsQueryOptions } from "@repo/hooks";

import { NoOrganization } from "@/components/organizations/no-organization";
import { requireActiveUser } from "@/lib/auth/guards";
import { failPage } from "@/lib/errors/fail-page";
import { getQueryClient } from "@/lib/get-query-client";
import { LAST_ORGANIZATION_COOKIE } from "@/lib/organizations/last-visited";
import { organizationRoot, parseOrganizationId } from "@/lib/routes";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Portal",
  description: "Opens the last organization you visited.",
  openGraph: { title: "Portal", description: "Opens the last organization you visited." },
  robots: { index: false, follow: false },
};

export default async function PortalPage() {
  await requireActiveUser();
  const lastVisited = (await cookies()).get(LAST_ORGANIZATION_COOKIE)?.value;
  const supabase = await createClient();
  const { data: organizationId, error } = await supabase.rpc("open_my_organization", {
    p_last_visited: parseOrganizationId(lastVisited ?? "")?.id,
  });
  if (error) throw failPage("portal/landing", error);

  const queryClient = getQueryClient();
  const mine = myOrganizationsQueryOptions(supabase);
  await queryClient.prefetchQuery(mine);
  if (organizationId) {
    const { publicIdOutput } = await getPublicAppSettings();
    const organizations = queryClient.getQueryData(mine.queryKey);
    const opened = organizations?.find(({ id }) => id === organizationId);
    redirect(organizationRoot(opened ?? { id: organizationId }, publicIdOutput));
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <NoOrganization />
    </HydrationBoundary>
  );
}
