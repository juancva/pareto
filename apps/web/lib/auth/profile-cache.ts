import "server-only";

import type { QueryClient } from "@tanstack/react-query";
import { profileKeys, toProfile } from "@repo/hooks";
import type { UserProfile } from "@repo/types/auth";
import { createClient } from "@/lib/supabase/server";

export async function seedMyProfile(queryClient: QueryClient, profile: UserProfile): Promise<void> {
  const supabase = await createClient();
  queryClient.setQueryData(profileKeys.mine(), toProfile(profile, supabase));
}
