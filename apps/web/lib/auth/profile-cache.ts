import "server-only";

import type { QueryClient } from "@tanstack/react-query";
import { profileKeys, toProfile, type UserProfile } from "@repo/hooks";
import { createClient } from "@/lib/supabase/server";

export async function seedMyProfile(queryClient: QueryClient, profile: UserProfile): Promise<void> {
  const supabase = await createClient();
  queryClient.setQueryData(profileKeys.mine(), toProfile(profile, supabase));
}
