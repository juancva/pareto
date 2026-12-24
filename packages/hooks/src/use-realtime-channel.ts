"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { subscribeToBroadcast, type BroadcastChannel } from "./subscribe-to-broadcast";

interface UseRealtimeChannelOptions {
  channel: BroadcastChannel;
  event: string;
  invalidateKey: readonly unknown[];
  alsoOnConnect?: boolean;
}

export function useRealtimeChannel({
  channel,
  event,
  invalidateKey,
  alsoOnConnect,
}: UseRealtimeChannelOptions): void {
  const queryClient = useQueryClient();

  const invalidateKeyRef = useRef(invalidateKey);
  useEffect(() => {
    invalidateKeyRef.current = invalidateKey;
  });

  useEffect(
    () =>
      subscribeToBroadcast({
        channel,
        event,
        alsoOnConnect,
        onChange: () => {
          void queryClient.invalidateQueries({ queryKey: invalidateKeyRef.current });
        },
      }),
    [channel, event, alsoOnConnect, queryClient],
  );
}
