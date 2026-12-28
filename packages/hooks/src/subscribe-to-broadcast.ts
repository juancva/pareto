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

function refetchBroadcastListeners(listeners: Set<BroadcastListener>, recovered: boolean) {
  listeners.forEach(({ onChange, alsoOnConnect }) => {
    if (recovered || alsoOnConnect) onChange();
  });
}

function listenForBroadcasts(
  channel: ReturnType<ReturnType<typeof createClient>["channel"]>,
  listeners: Set<BroadcastListener>,
) {
  return channel.on("broadcast", { event: "*" }, (message) => {
    listeners.forEach(({ event, onChange }) => {
      if (event === message.event) onChange();
    });
  });
}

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
  let subscribed = false;
  let latestAttempt = 0;
  let mayHaveMissedEvents = false;
  let hasSignedOut = false;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const close = () => {
    clearTimeout(retry);
    latestAttempt += 1;
    const closing = active;
    active = null;
    subscribed = false;
    if (closing) void supabase.removeChannel(closing);
  };

  const open = async (retryDelay = 1_000) => {
    clearTimeout(retry);
    const attempt = ++latestAttempt;
    let name = channel;
    if (typeof name === "function") {
      const { data: actorId, error } = await supabase.rpc("get_my_actor_id");
      if (attempt !== latestAttempt) return;
      if (error && error.code !== "42501") {
        mayHaveMissedEvents = true;
        retry = setTimeout(() => void open(Math.min(retryDelay * 2, 8_000)), retryDelay);
        return;
      }
      if (!actorId) {
        mayHaveMissedEvents = true;
        close();
        return refetchBroadcastListeners(listeners, true);
      }
      name = name(actorId);
    }
    if (active && name === activeName) {
      if (!subscribed || !mayHaveMissedEvents) return;
      mayHaveMissedEvents = false;
      return refetchBroadcastListeners(listeners, true);
    }
    close();

    activeName = name;
    // oxlint-disable-next-line eslint-js/no-restricted-syntax -- the one place that opens a channel
    const opened = supabase.channel(name, { config: { private: true } });
    active = opened;
    listenForBroadcasts(opened, listeners).subscribe((status, error) => {
      if (opened !== active) return;
      subscribed = status === "SUBSCRIBED";
      const recovered = subscribed && mayHaveMissedEvents;
      mayHaveMissedEvents = !subscribed;
      if (status === "CLOSED") active = null;
      if (hasSignedOut && isRefusedJoin(error)) close();
      if (subscribed) refetchBroadcastListeners(listeners, recovered);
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
