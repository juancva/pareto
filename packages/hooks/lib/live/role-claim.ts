"use client";

import type { QueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { profileQueryOptions } from "../queries/profile";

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
    if (!data) return;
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
  };

  return async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const profile = profileQueryOptions(supabase);
    await queryClient.prefetchQuery(profile);
    const role = queryClient.getQueryData(profile.queryKey)?.appRole;
    const cache = queryClient.getQueryCache();
    const query = cache.find<unknown, unknown>({ queryKey: profile.queryKey });
    if (!role || !query) return;
    await refreshRoleClaim(role).catch((error: unknown) => {
      if (error instanceof Error) cache.config.onError?.(error, query);
    });
  };
}
