import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";

import { WelcomeForm } from "@/components/auth/welcome-form";
import { DeactivationGuard } from "@/components/deactivation-guard";
import { requireActiveUserEvenUnnamed } from "@/lib/auth/guards";
import { hasFullName } from "@/lib/auth/has-full-name";
import { seedMyProfile } from "@/lib/auth/profile-cache";
import { DEFAULT_AUTHENTICATED_ROUTE, validateRedirectUrl } from "@/lib/auth/redirect";
import { getQueryClient } from "@/lib/get-query-client";

export const metadata: Metadata = { title: "Your name" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ "return-url"?: string | string[] }>;
}) {
  const { profile } = await requireActiveUserEvenUnnamed();
  const { "return-url": asked } = await searchParams;
  const destination =
    validateRedirectUrl(typeof asked === "string" ? asked : null) ?? DEFAULT_AUTHENTICATED_ROUTE;
  if (hasFullName(profile)) redirect(destination);

  const queryClient = getQueryClient();
  await seedMyProfile(queryClient, profile);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DeactivationGuard>
        <WelcomeForm destination={destination} />
      </DeactivationGuard>
    </HydrationBoundary>
  );
}
