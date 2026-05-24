"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@pareto/db";
import { profileKeys } from "./query-keys/profile";

/**
 * Subscribes to Realtime broadcast on the current user's profile changes
 * and invalidates the React Query cache. Side-effect only (returns void).
 *
 * TOKEN_REFRESHED handling: supabase-js does not auto-rejoin broadcast channels
 * after a token refresh. We listen for the event and fire the async setup
 * again (fire-and-forget from the sync listener). Per auth-listener-sync-only
 * standard, the listener itself contains no await.
 *
 * Stays inline (Pattern B in the realtime-by-default standard) instead of using
 * useRealtimeChannel because the channel name is user-scoped and only resolvable
 * after the async getClaims() round-trip. useRealtimeChannel takes a static
 * channel string at the call site and cannot model that dependency.
 */
function useRealtimeProfile(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    let signedOut = false;

    const setup = async () => {
      const { data } = await supabase.auth.getClaims();
      const userId = data?.claims?.sub;
      // signedOut guards the SIGNED_OUT-during-setup race: if sign-out fires
      // while we are awaiting getClaims(), do not create a channel for the
      // session that just ended.
      if (!userId || cancelled || signedOut) return;

      // Remove any previously created channel before creating a new one
      // (handles re-subscribe on TOKEN_REFRESHED without double-subscription).
      if (channel) {
        supabase.removeChannel(channel);
        channel = null;
      }

      // Private channel: server-side RLS on realtime.messages enforces that
      // only the topic owner can receive messages on user:{uid}:profile.
      // Migration 20260514040329 adds the broadcast trigger + RLS policy.
      const ch = supabase
        .channel(`user:${userId}:profile`, { config: { private: true } })
        .on("broadcast", { event: "profile_updated" }, () => {
          queryClient.invalidateQueries({ queryKey: profileKeys.mine() });
        })
        .subscribe();

      // S3-C04: also check signedOut. SIGNED_OUT may fire between the line-37
      // gate and subscribe() completion; without this branch the channel for
      // the just-ended session would leak until unmount. The unconditional
      // removeChannel covers both fast-unmount AND mid-setup sign-out.
      if (cancelled || signedOut) {
        supabase.removeChannel(ch);
        return;
      }

      channel = ch;
    };

    setup();

    // Re-subscribe after token refresh: broadcast channels do not auto-rejoin.
    // The listener MUST stay synchronous (auth-listener-sync-only standard).
    // setup() is fired-and-forgotten: we do NOT await inside the listener.
    const {
      data: { subscription: authSubscription },
    } = supabase.auth.onAuthStateChange((event) => {
      // S4-C01: SIGNED_IN rebuild branch. supabase-js fires SIGNED_IN (not
      // TOKEN_REFRESHED) on initial sign-in; cross-tab SIGNED_OUT -> SIGNED_IN
      // would leave the channel torn down without this branch.
      if (event === "TOKEN_REFRESHED" || event === "SIGNED_IN") {
        // Fire async setup without awaiting — sync listener requirement.
        // setup() will removeChannel(channel) before re-subscribing.
        signedOut = false;
        void setup();
      } else if (event === "SIGNED_OUT") {
        // Tear down the channel on sign-out from another tab to avoid leaking
        // a subscribed connection until unmount. signedOut also short-circuits
        // any in-flight setup() that is awaiting getClaims().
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
  }, [queryClient]);
}

export { useRealtimeProfile };
