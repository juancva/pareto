"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";

interface UseRealtimeChannelOptions {
  channel: string;
  event: string;
  invalidateKey: readonly unknown[];
}

export function useRealtimeChannel({
  channel,
  event,
  invalidateKey,
}: UseRealtimeChannelOptions): void {
  const queryClient = useQueryClient();

  const invalidateKeyRef = useRef(invalidateKey);
  useEffect(() => {
    invalidateKeyRef.current = invalidateKey;
  });

  useEffect(() => {
    const supabase = createClient();

    const isDev = typeof process !== "undefined" && process.env?.NODE_ENV !== "production";
    let sawEvent = false;
    let silenceTimer: ReturnType<typeof setTimeout> | null = null;

    const subscribe = () => {
      sawEvent = false;
      if (silenceTimer) clearTimeout(silenceTimer);
      const ch = supabase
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
      if (authEvent === "TOKEN_REFRESHED" || authEvent === "SIGNED_IN") {
        if (activeChannel) supabase.removeChannel(activeChannel);
        activeChannel = subscribe();
      } else if (authEvent === "SIGNED_OUT") {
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
