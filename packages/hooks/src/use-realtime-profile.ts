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

  const syncRoleClaim = async () => {
    try {
      const profile = await queryClient.fetchQuery(profileQueryOptions(supabase));
      if (!profile || stopped) return;
      const { data } = await supabase.auth.getClaims();
      if (!data) return;
      if (profile.appRole === data.claims.app_role) {
        roleAlreadyRequested = null;
      } else if (profile.appRole !== roleAlreadyRequested) {
        roleAlreadyRequested = profile.appRole;
        const { error } = await supabase.auth.refreshSession();
        if (error) roleAlreadyRequested = null;
      }
    } catch {
      roleAlreadyRequested = null;
    }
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
