import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { createLoader } from "nuqs/server";
import {
  myOrganizationsQueryOptions,
  organizationInvitationsQueryOptions,
  organizationMembersQueryOptions,
} from "@repo/hooks";
import { isNamedBy } from "@repo/utils";

import { OrganizationPage } from "@/components/organizations/organization-page";
import { requireActiveUser } from "@/lib/auth/guards";
import { getQueryClient } from "@/lib/get-query-client";
import { managesOrganization } from "@/lib/organizations/org-roles";
import { notFound } from "next/navigation";
import { parseOrganizationId } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";
import { membersSearchParams, toMembersParams } from "./search-params";

const description =
  "Rename your organization, see who belongs to it, invite people by email, change their roles, or leave it when you no longer need it.";

export const metadata: Metadata = {
  title: "Organization",
  description,
  openGraph: { title: "Organization", description },
};

const loadSearchParams = createLoader(membersSearchParams);

interface PageProps {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function Page({ params, searchParams }: PageProps) {
  const { profile } = await requireActiveUser();
  const selector = parseOrganizationId((await params).organizationId);
  if (!selector) notFound();
  const members = toMembersParams(await loadSearchParams(searchParams));

  const supabase = await createClient();
  const queryClient = getQueryClient();
  const mine = myOrganizationsQueryOptions(supabase);
  await queryClient.prefetchQuery(mine);
  const organization = queryClient
    .getQueryData(mine.queryKey)
    ?.find((candidate) => isNamedBy(candidate, selector));
  if (organization) {
    await Promise.all([
      queryClient.prefetchQuery(
        organizationMembersQueryOptions(supabase, organization.id, members),
      ),
      managesOrganization(organization.orgRole) &&
        queryClient.prefetchQuery(organizationInvitationsQueryOptions(supabase, organization.id)),
    ]);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <OrganizationPage selector={selector} viewerId={profile.id} />
    </HydrationBoundary>
  );
}
