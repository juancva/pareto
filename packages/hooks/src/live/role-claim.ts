import type { QueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { profileQueryOptions } from "../queries/profile";
import { profileKeys } from "../query-keys/profile";

export function createRoleClaimSync(queryClient: QueryClient): () => Promise<void> {
  const supabase = createClient();
  let roleAlreadyRequested: string | null = null;

  const requestNewSession = async () => {
    const { error } = await supabase.auth.refreshSession();
    if (!error) return;
    const { data, error: sessionError } = await supabase.auth.getSession();
    const signedOut = !data.session && !sessionError;
    if (!signedOut) throw error;
  };

  const refreshRoleClaim = async (role: string) => {
    const { data } = await supabase.auth.getClaims();
    if (!data) return role;
    if (role === data.claims.app_role) {
      roleAlreadyRequested = null;
    } else if (role !== roleAlreadyRequested) {
      roleAlreadyRequested = role;
      try {
        await requestNewSession();
      } catch (error) {
        roleAlreadyRequested = null;
        throw error;
      }
    }
    return role;
  };

  return async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const profile = profileQueryOptions(supabase);
    await queryClient.prefetchQuery(profile);
    const role = queryClient.getQueryData(profile.queryKey)?.appRole;
    if (!role) return;
    await queryClient.prefetchQuery({
      queryKey: [...profileKeys.all, "role-claim", role],
      queryFn: () => refreshRoleClaim(role),
      staleTime: 0,
      gcTime: 0,
    });
  };
}
