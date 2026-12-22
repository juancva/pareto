"use client";

import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { profileKeys } from "./query-keys/profile";
import { profileQueryOptions } from "./queries/profile";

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

function startProfileRealtime(queryClient: QueryClient): () => void {
  const supabase = createClient();
  let channel: ReturnType<typeof supabase.channel> | null = null;
  let cancelled = false;
  let signedOut = false;

  const refreshRoleClaim = async (role: string) => {
    const { data } = await supabase.auth.getClaims();
    const claimRole = (data?.claims as { app_role?: string } | undefined)?.app_role ?? null;
    if (role === claimRole) return role;
    const { error } = await supabase.auth.refreshSession();
    if (error && !signedOut) throw error;
    return role;
  };

  const syncRoleClaim = async () => {
    const { queryKey } = profileQueryOptions(supabase);
    await queryClient.prefetchQuery(profileQueryOptions(supabase));
    const role = queryClient.getQueryData(queryKey)?.appRole;
    if (!role || cancelled || signedOut) return;
    await queryClient.prefetchQuery({
      queryKey: [...profileKeys.all, "role-claim", role],
      queryFn: () => refreshRoleClaim(role),
      staleTime: 0,
      gcTime: 0,
    });
  };

  const setup = async () => {
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId || cancelled || signedOut) return;

    if (channel) {
      supabase.removeChannel(channel);
      channel = null;
    }

    const ch = supabase
      .channel(`user:${userId}:profile`, { config: { private: true } })
      .on("broadcast", { event: "profile_updated" }, () => {
        queryClient.invalidateQueries({ queryKey: profileKeys.mine() });
        void syncRoleClaim();
      })
      .subscribe();

    if (cancelled || signedOut) {
      supabase.removeChannel(ch);
      return;
    }

    channel = ch;
  };

  setup();

  // Keep this listener synchronous; awaiting a Supabase call inside onAuthStateChange can deadlock the client.
  const {
    data: { subscription: authSubscription },
  } = supabase.auth.onAuthStateChange((event) => {
    if (event === "TOKEN_REFRESHED" || event === "SIGNED_IN") {
      signedOut = false;
      void setup();
    } else if (event === "SIGNED_OUT") {
      signedOut = true;
      if (channel) {
        supabase.removeChannel(channel);
        channel = null;
      }
    }
  });

  return () => {
    cancelled = true;
    authSubscription.unsubscribe();
    if (channel) supabase.removeChannel(channel);
  };
}

export { useRealtimeProfile };
