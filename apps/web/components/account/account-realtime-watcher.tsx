"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@pareto/db";

/**
 * The account page is a Server Component that reads `profile` via
 * `requireActiveUser()` at request time. The data flows through props into
 * client forms with local useState, NOT through React Query. As a result,
 * `useRealtimeProfile()` (which only invalidates the React Query cache) does
 * not refresh this page.
 *
 * This watcher subscribes to the same `user:{userId}:profile` broadcast and
 * calls `router.refresh()` so the Server Component re-renders with fresh
 * data from the DB. Mounted once per session inside `AccountSettingsView`.
 */
function AccountRealtimeWatcher({ userId }: { userId: string }) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`user:${userId}:profile`)
      .on("broadcast", { event: "profile_updated" }, () => {
        router.refresh();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, router]);

  return null;
}

export { AccountRealtimeWatcher };
