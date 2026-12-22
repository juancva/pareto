"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";

interface UseRealtimeChannelOptions {
  /** Supabase Realtime channel name. Must be unique per stream (e.g. `app-settings-updates`). */
  channel: string;
  /** Broadcast event name to listen for (e.g. `settings_changed`). */
  event: string;
  /**
   * TanStack Query key invalidated whenever the broadcast event fires. The hook reads this
   * value via a ref so callers may pass a fresh array on each render without forcing a
   * re-subscribe; only `channel` and `event` drive the subscription lifecycle.
   */
  invalidateKey: readonly unknown[];
}

/**
 * Universal "broadcast channel + invalidate React Query" hook. Side-effect only (returns void).
 *
 * Replaces the four near-clone realtime hooks that differed only in three strings:
 * useRealtimeAppSettings, useRealtimeAdminAuditLogs, useRealtimeLegalPages,
 * useRealtimeAdminUsers (deleted in Phase 3 S1). Forks adding a new entity wire realtime
 * with one call instead of copy-pasting 30 lines of boilerplate.
 *
 * TOKEN_REFRESHED re-subscribe is built in: supabase-js does not auto-rejoin broadcast
 * channels after a token refresh, so the hook re-subscribes manually. The auth listener
 * stays synchronous per the auth-listener-sync-only standard (no await inside the callback).
 *
 * Out of scope by design (see ADR-0078, S1 entry):
 * - User-scoped channels that derive a userId from getClaims() (`useRealtimeProfile`).
 * - postgres_changes streams with row-level filters (`useRealtimeNotifications`).
 * Those two stay inline because they differ in mechanism, not just configuration.
 */
export function useRealtimeChannel({
  channel,
  event,
  invalidateKey,
}: UseRealtimeChannelOptions): void {
  const queryClient = useQueryClient();

  // Ref so the channel closure reads the latest key without re-mounting on each render.
  const invalidateKeyRef = useRef(invalidateKey);
  useEffect(() => {
    invalidateKeyRef.current = invalidateKey;
  });

  useEffect(() => {
    const supabase = createClient();

    // Dev-only silent-failure guard. Two-layer ACL (private=true + SELECT
    // policy on realtime.messages) means a channel without a matching policy
    // subscribes successfully but never receives events. The UI looks healthy
    // while invalidation never fires. In dev, log a warning after 30s of
    // silence so the missing policy surfaces during development instead of
    // production. Skipped in production: avoids noisy logs and accidental PII.
    const isDev = typeof process !== "undefined" && process.env?.NODE_ENV !== "production";
    let sawEvent = false;
    let silenceTimer: ReturnType<typeof setTimeout> | null = null;

    const subscribe = () => {
      sawEvent = false;
      if (silenceTimer) clearTimeout(silenceTimer);
      const ch = supabase
        // Private channel: server emits broadcasts with private=true and a
        // SELECT policy on realtime.messages gates who can subscribe. ACL is
        // enforced server-side by the "Admin realtime topics" policy; this
        // flag is the client opt-in required for the gate to apply.
        // Without it the client never passes the gate and receives zero events.
        .channel(channel, { config: { private: true } })
        .on("broadcast", { event }, () => {
          sawEvent = true;
          if (silenceTimer) {
            clearTimeout(silenceTimer);
            silenceTimer = null;
          }
          queryClient.invalidateQueries({ queryKey: invalidateKeyRef.current });
        })
        .subscribe((status) => {
          if (isDev && status === "SUBSCRIBED" && !silenceTimer) {
            silenceTimer = setTimeout(() => {
              if (!sawEvent) {
                console.warn(
                  `[useRealtimeChannel] No events on "${channel}" (event "${event}") after 30s. ` +
                    `If this channel should be receiving broadcasts, verify the SELECT policy on realtime.messages covers it.`,
                );
              }
            }, 30_000);
          }
        });
      return ch;
    };

    let activeChannel: ReturnType<typeof supabase.channel> | null = subscribe();

    const {
      data: { subscription: authSubscription },
    } = supabase.auth.onAuthStateChange((authEvent) => {
      // S4-C01: SIGNED_IN rebuild branch. supabase-js fires SIGNED_IN (not
      // TOKEN_REFRESHED) on initial sign-in. Without this branch, a cross-tab
      // sign-in after sign-out would leave the channel torn down until full
      // page reload. Sister fix in realtime-refresh-listener.tsx (apps/web)
      // already had this; client hooks were drifting.
      if (authEvent === "TOKEN_REFRESHED" || authEvent === "SIGNED_IN") {
        if (activeChannel) supabase.removeChannel(activeChannel);
        activeChannel = subscribe();
      } else if (authEvent === "SIGNED_OUT") {
        // Tear down the channel so a sign-out from another tab does not leak
        // a subscribed connection in this tab until unmount. Null the ref so
        // the unmount cleanup does not call removeChannel twice on a stale
        // reference.
        if (activeChannel) supabase.removeChannel(activeChannel);
        activeChannel = null;
      }
    });

    return () => {
      if (silenceTimer) clearTimeout(silenceTimer);
      authSubscription.unsubscribe();
      if (activeChannel) supabase.removeChannel(activeChannel);
    };
  }, [channel, event, queryClient]);
}
