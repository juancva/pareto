"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { profileKeys } from "./query-keys/profile";

/**
 * Subscribes to Realtime broadcast on the current user's profile changes
 * and invalidates the React Query cache. Side-effect only (returns void).
 */
function useRealtimeProfile(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    const setup = async () => {
      const { data } = await supabase.auth.getClaims();
      const userId = data?.claims?.sub;
      if (!userId || cancelled) return;

      channel = supabase
        .channel(`user:${userId}:profile`)
        .on("broadcast", { event: "profile_updated" }, () => {
          queryClient.invalidateQueries({ queryKey: profileKeys.mine() });
        })
        .subscribe();
    };

    setup();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [queryClient]);
}

export { useRealtimeProfile };
