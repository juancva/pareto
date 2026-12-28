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
    p_last_visited: parseOrganizationId(lastVisited ?? "") ?? undefined,
  });
  if (error) throw failPage("portal/landing", error);
  if (organizationId) {
    const { publicIdOutput } = await getPublicAppSettings();
    redirect(organizationRoot({ id: organizationId }, publicIdOutput));
  }

  const queryClient = getQueryClient();
  await queryClient.prefetchQuery(myOrganizationsQueryOptions(supabase));
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <NoOrganization />
    </HydrationBoundary>
  );
}
