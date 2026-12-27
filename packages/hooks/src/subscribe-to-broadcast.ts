"use client";

import { createClient, forgetRealtimeUser } from "@repo/db";

export type BroadcastChannel = string | ((userId: string) => string);

export const personalChannel = (userId: string) => `user:${userId}:profile`;

interface BroadcastSubscription {
  channel: BroadcastChannel;
  event: string;
  onChange: () => void;
  alsoOnConnect?: boolean;
}

type BroadcastListener = Omit<BroadcastSubscription, "channel">;

interface SharedConnection {
  listeners: Set<BroadcastListener>;
  disconnect: () => void;
}

const isRefusedJoin = (error: Error | undefined) => /^Unauthorized\b/.test(error?.message ?? "");

const connections = new Map<BroadcastChannel, SharedConnection>();

export function subscribeToBroadcast({
  channel,
  event,
  onChange,
  alsoOnConnect = false,
}: BroadcastSubscription): () => void {
  const listener = { event, onChange, alsoOnConnect };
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
  let hasSignedOut = false;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const close = () => {
    clearTimeout(retry);
    latestAttempt += 1;
    const closing = active;
    active = null;
    if (closing) void supabase.removeChannel(closing);
  };

  const open = async (mayRetry = true) => {
    clearTimeout(retry);
    const attempt = ++latestAttempt;
    let name = channel;
    if (typeof name === "function") {
      const { data: actorId, error } = await supabase.rpc("get_my_actor_id");
      if (attempt !== latestAttempt) return;
      if (error && error.code !== "42501") {
        if (mayRetry) retry = setTimeout(() => void open(false), 1_000);
        return;
      }
      if (!actorId) {
        mayHaveMissedEvents = true;
        return close();
      }
      name = name(actorId);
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
      .subscribe((status, error) => {
        if (opened !== active) return;
        const recovered = status === "SUBSCRIBED" && mayHaveMissedEvents;
        mayHaveMissedEvents = status !== "SUBSCRIBED";
        if (status === "CLOSED") active = null;
        if (hasSignedOut && isRefusedJoin(error)) close();
        if (status !== "SUBSCRIBED") return;
        listeners.forEach(({ onChange, alsoOnConnect }) => {
          if (recovered || alsoOnConnect) onChange();
        });
      });
  };

  void open();

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((authEvent) => {
    if (authEvent === "TOKEN_REFRESHED" || authEvent === "SIGNED_IN") {
      hasSignedOut = false;
      void open();
    } else if (authEvent === "SIGNED_OUT") {
      close();
      mayHaveMissedEvents = true;
      hasSignedOut = true;
      if (typeof channel !== "string") return;
      forgetRealtimeUser(supabase);
      void open();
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
