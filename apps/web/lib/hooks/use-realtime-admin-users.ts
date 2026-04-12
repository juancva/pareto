"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { adminKeys } from "@blueprint/hooks";

/**
 * Subscribes to Realtime broadcast on admin-relevant profile changes
 * (role, activation status) and invalidates the admin users cache.
 * Side-effect only (returns void).
 */
function useRealtimeAdminUsers(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel("admin-users-updates")
      .on("broadcast", { event: "user_updated" }, () => {
        queryClient.invalidateQueries({ queryKey: adminKeys.users() });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);
}

export { useRealtimeAdminUsers };
