import "server-only";

import { dehydrate, type DehydratedState } from "@tanstack/react-query";
import { profileKeys, toProfile } from "@repo/hooks";
import type { UserProfile } from "@repo/types/auth";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";

/**
 * Live Query seed (Mechanism A, ADR-0132): populates the cache slot
 * useProfile() reads with the raw row an auth guard already fetched (zero
 * extra fetch) and returns the dehydrated state for a HydrationBoundary.
 * The server client exists only so toProfile can derive the avatar URL.
 *
 * Shared by every authenticated layout that renders useProfile() consumers
 * (NavUser, AppSidebar, SiteHeader); keep the seeding ritual here, not
 * copy-pasted per layout.
 */
export async function dehydratedProfileState(profile: UserProfile): Promise<DehydratedState> {
  const supabase = await createClient();
  const queryClient = getQueryClient();
  queryClient.setQueryData(profileKeys.mine(), toProfile(profile, supabase));
  return dehydrate(queryClient);
}
