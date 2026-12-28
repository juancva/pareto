import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { myOrganizationsQueryOptions } from "@repo/hooks";

import { OrganizationGate } from "@/components/organizations/organization-gate";
import { requireActiveUser } from "@/lib/auth/guards";
import { getQueryClient } from "@/lib/get-query-client";
import { notFound } from "next/navigation";
import { isOrganizationId } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

interface OrganizationLayoutProps {
  children: React.ReactNode;
  params: Promise<{ organizationId: string }>;
}

export default async function OrganizationLayout({ children, params }: OrganizationLayoutProps) {
  await requireActiveUser();
  const { organizationId } = await params;
  if (!isOrganizationId(organizationId)) notFound();
  const queryClient = getQueryClient();
  await queryClient.prefetchQuery(myOrganizationsQueryOptions(await createClient()));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <OrganizationGate key={organizationId} publicId={organizationId}>
        {children}
      </OrganizationGate>
    </HydrationBoundary>
  );
}
