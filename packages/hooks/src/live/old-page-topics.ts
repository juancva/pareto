"use client";

import { subscribeToBroadcast } from "../subscribe-to-broadcast";

interface PageTopic {
  channel: "app-settings-updates" | "legal-pages-updates";
  event: string;
  onChange: () => void;
}

export function subscribeToPageTopic({ channel, event, onChange }: PageTopic): () => void {
  return subscribeToBroadcast(channel, {
    onMessage: (received) => {
      if (received === event) onChange();
    },
    onRecover: (isReconnect) => {
      if (isReconnect) onChange();
    },
  });
}
