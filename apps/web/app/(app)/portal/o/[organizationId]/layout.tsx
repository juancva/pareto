import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { myOrganizationsQueryOptions } from "@repo/hooks";

import { OrganizationGate } from "@/components/organizations/organization-gate";
import { OrganizationNotice } from "@/components/organizations/organization-notice";
import { requireActiveUser } from "@/lib/auth/guards";
import { failPage } from "@/lib/errors/fail-page";
import { getQueryClient } from "@/lib/get-query-client";
import { createClient } from "@/lib/supabase/server";

interface OrganizationLayoutProps {
  children: React.ReactNode;
  params: Promise<{ organizationId: string }>;
}

export default async function OrganizationLayout({ children, params }: OrganizationLayoutProps) {
  await requireActiveUser();
  const { organizationId } = await params;
  const queryClient = getQueryClient();
  const organizations = await queryClient
    .fetchQuery(myOrganizationsQueryOptions(await createClient()))
    .catch((error: unknown) => {
      throw failPage("portal/organization", error);
    });

  if (!organizations.some(({ id }) => id === organizationId)) {
    return (
      <OrganizationNotice
        title="This organization is not available to you"
        description="The link is wrong, or you are not a member."
        next={organizations[0]}
      />
    );
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <OrganizationGate key={organizationId} organizationId={organizationId}>
        {children}
      </OrganizationGate>
    </HydrationBoundary>
  );
}
