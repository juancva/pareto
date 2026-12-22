"use client";

import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { profileKeys } from "./query-keys/profile";
import { profileQueryOptions } from "./queries/profile";
import { subscribeToBroadcast } from "./subscribe-to-broadcast";

let activeConsumers = 0;
let stopSharedChannel: (() => void) | null = null;

function useRealtimeProfile(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    activeConsumers += 1;
    if (activeConsumers === 1) {
      stopSharedChannel = startProfileRealtime(queryClient);
    }
    return () => {
      activeConsumers -= 1;
      if (activeConsumers === 0 && stopSharedChannel) {
        stopSharedChannel();
        stopSharedChannel = null;
      }
    };
  }, [queryClient]);
}

const profileChannel = (userId: string) => `user:${userId}:profile`;

function startProfileRealtime(queryClient: QueryClient): () => void {
  const supabase = createClient();
  let stopped = false;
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

  const syncRoleClaim = async () => {
    const { queryKey } = profileQueryOptions(supabase);
    await queryClient.prefetchQuery(profileQueryOptions(supabase));
    const role = queryClient.getQueryData(queryKey)?.appRole;
    if (!role || stopped) return;
    await queryClient.prefetchQuery({
      queryKey: [...profileKeys.all, "role-claim", role],
      queryFn: () => refreshRoleClaim(role),
      staleTime: 0,
      gcTime: 0,
    });
  };

  const unsubscribe = subscribeToBroadcast({
    channel: profileChannel,
    event: "profile_updated",
    onChange: () => {
      void queryClient.invalidateQueries({ queryKey: profileKeys.mine() });
      void syncRoleClaim();
    },
  });

  return () => {
    stopped = true;
    unsubscribe();
  };
}

export { useRealtimeProfile };
