"use client";

import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { profileKeys } from "./query-keys/profile";
import { profileQueryOptions } from "./queries/profile";

/**
 * Subscribes to Realtime broadcast on the current user's profile changes
 * and invalidates the React Query cache. Side-effect only (returns void).
 *
 * Role-claim staleness fix (ADR-0129): on each profile_updated event the hook
 * also compares the fresh `app_role` against the `app_role` JWT claim and calls
 * refreshSession() ONLY when they differ, minting a token with the new role
 * (~1-2s online window). Non-role edits (avatar, name) find role == claim and
 * never refresh (anti-loop).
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
// Module-level refcount: many components consume useProfile() on the same page
// (NavUser, AppSidebar, SiteHeader, DeactivationGuard), and each mounts this
// hook. One tab needs exactly ONE `user:{uid}:profile` channel; without the
// refcount every consumer joined its own copy (N policy evaluations per join,
// N syncRoleClaim runs per broadcast). First consumer starts the subscription,
// last one tears it down. Single JS context per tab makes module state safe.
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

/** The actual subscription lifecycle (one instance per tab). Returns teardown. */
function startProfileRealtime(queryClient: QueryClient): () => void {
  const supabase = createClient();
  let channel: ReturnType<typeof supabase.channel> | null = null;
  let cancelled = false;
  let signedOut = false;

  // ADR-0129 staleness fix. The broadcast payload is deliberately stripped to
  // the event marker (see broadcast_profile_change), so the fresh role comes
  // from the canonical profile query; fetchQuery dedupes with the refetch the
  // invalidation already triggers. refreshSession() fires ONLY when the fresh
  // role differs from the claim: a non-role edit is a no-op (anti-loop), and
  // the TOKEN_REFRESHED it emits re-subscribes this channel without producing
  // another broadcast, so there is no feedback loop. An absent claim (fork
  // without the hook enabled, or a pre-hook token) also counts as "differs":
  // at worst one bounded refresh per profile edit, and it heals the
  // just-enabled-hook case.
  const syncRoleClaim = async () => {
    try {
      const profile = await queryClient.fetchQuery(profileQueryOptions(supabase));
      if (!profile || cancelled || signedOut) return;
      const { data } = await supabase.auth.getClaims();
      const claimRole = (data?.claims as { app_role?: string } | undefined)?.app_role ?? null;
      if (profile.appRole !== claimRole) {
        await supabase.auth.refreshSession();
      }
    } catch {
      // The claim is an optimization (ADR-0129): on failure the token simply
      // stays stale until expiry; the server-side requireRole floor holds.
    }
  };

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
        // Fire-and-forget: the broadcast callback stays synchronous.
        void syncRoleClaim();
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
}

export { useRealtimeProfile };
