"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { subscribeToBroadcast } from "./subscribe-to-broadcast";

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

  useEffect(
    () =>
      subscribeToBroadcast({
        channel,
        event,
        onChange: () => {
          void queryClient.invalidateQueries({ queryKey: invalidateKeyRef.current });
        },
      }),
    [channel, event, queryClient],
  );
}
