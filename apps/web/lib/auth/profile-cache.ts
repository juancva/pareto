import "server-only";

import { dehydrate, type DehydratedState } from "@tanstack/react-query";
import { profileKeys, toProfile } from "@repo/hooks";
import type { UserProfile } from "@repo/types/auth";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";

export async function dehydratedProfileState(profile: UserProfile): Promise<DehydratedState> {
  const supabase = await createClient();
  const queryClient = getQueryClient();
  queryClient.setQueryData(profileKeys.mine(), toProfile(profile, supabase));
  return dehydrate(queryClient);
}
