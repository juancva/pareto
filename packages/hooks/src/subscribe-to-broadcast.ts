"use client";

import { createClient } from "@repo/db";

type BroadcastChannel = string | ((userId: string) => string);

interface BroadcastSubscription {
  channel: BroadcastChannel;
  event: string;
  onChange: () => void;
}

type BroadcastListener = Omit<BroadcastSubscription, "channel">;

interface SharedConnection {
  listeners: Set<BroadcastListener>;
  disconnect: () => void;
}

const connections = new Map<BroadcastChannel, SharedConnection>();

export function subscribeToBroadcast({
  channel,
  event,
  onChange,
}: BroadcastSubscription): () => void {
  const listener = { event, onChange };
  const connection = connections.get(channel) ?? connect(channel);
  connections.set(channel, connection);
  connection.listeners.add(listener);

  return () => {
    if (!connection.listeners.delete(listener) || connection.listeners.size > 0) return;
    connections.delete(channel);
    connection.disconnect();
  };
}

function connect(channel: BroadcastChannel): SharedConnection {
  const supabase = createClient();
  const listeners = new Set<BroadcastListener>();
  let active: ReturnType<typeof supabase.channel> | null = null;
  let activeName: string | null = null;
  let latestAttempt = 0;
  let mayHaveMissedEvents = false;

  const close = () => {
    latestAttempt += 1;
    const closing = active;
    active = null;
    if (closing) void supabase.removeChannel(closing);
  };

  const open = async () => {
    const attempt = ++latestAttempt;
    let name = channel;
    if (typeof name === "function") {
      const { data } = await supabase.auth.getClaims();
      if (!data?.claims.sub || attempt !== latestAttempt) return;
      name = name(data.claims.sub);
    }
    if (active && name === activeName) return;
    close();

    activeName = name;
    const opened = supabase.channel(name, { config: { private: true } });
    active = opened;
    opened
      .on("broadcast", { event: "*" }, (message) => {
        listeners.forEach(({ event, onChange }) => {
          if (event === message.event) onChange();
        });
      })
      .subscribe((status) => {
        if (opened !== active) return;
        const recovered = status === "SUBSCRIBED" && mayHaveMissedEvents;
        mayHaveMissedEvents = status !== "SUBSCRIBED";
        if (status === "CLOSED") active = null;
        if (recovered) listeners.forEach(({ onChange }) => onChange());
      });
  };

  void open();

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((authEvent) => {
    if (authEvent === "TOKEN_REFRESHED" || authEvent === "SIGNED_IN") {
      void open();
    } else if (authEvent === "SIGNED_OUT") {
      close();
      mayHaveMissedEvents = true;
    }
  });

  return {
    listeners,
    disconnect: () => {
      subscription.unsubscribe();
      close();
    },
  };
}
