"use client";

import { useEffect } from "react";
import {
  focusManager,
  onlineManager,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { isLive, usesAnyOf } from "../reads/live-query";
import { isShownByServerPages } from "../reads/server-read";
import { subscribeToBroadcast } from "../subscribe-to-broadcast";
import { RECOVERY } from "./recovery-timing";
import { createLiveRefetch } from "./refetch-live-queries";
import { createRoleClaimSync } from "./role-claim";
import { keepServerPageCurrent } from "./server-page";

const PUBLIC_TOPIC = "public";
const personalTopic = (userId: string) => `user:${userId}:profile`;

const tableIn = (payload: unknown) =>
  typeof payload === "object" && payload !== null && "table" in payload ? payload.table : null;

function createSoonest(run: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let runsAt = Infinity;

  const cancel = () => {
    clearTimeout(timer);
    runsAt = Infinity;
  };
  const within = (ms: number) => {
    const time = Date.now() + ms;
    if (time >= runsAt) return;
    cancel();
    runsAt = time;
    timer = setTimeout(() => {
      runsAt = Infinity;
      run();
    }, ms);
  };
  return { within, cancel };
}

function listen(queryClient: QueryClient, refreshPage: () => void): () => void {
  const refetchLive = createLiveRefetch(queryClient);
  const syncRoleClaim = createRoleClaimSync(queryClient);
  const serverPage = keepServerPageCurrent(queryClient, refreshPage);
  let hasStopped = false;
  const changedTables = new Set<unknown>();

  const readAgain = async (
    isAffected: Parameters<typeof refetchLive>[0],
    touchesProfile: boolean,
  ) => {
    await refetchLive(isAffected);
    if (touchesProfile && !hasStopped) await syncRoleClaim();
  };

  const notices = createSoonest(() => {
    const tables = new Set(changedTables);
    changedTables.clear();
    void readAgain(usesAnyOf(tables), tables.has("profiles"));
  });
  const recovery = createSoonest(() => {
    notices.cancel();
    changedTables.clear();
    void readAgain(isLive, true);
    serverPage.refreshSoon();
  });

  const recoverSoon = () => recovery.within(RECOVERY.groupNoticesMs);
  const recoverAfterReconnect = () =>
    recovery.within(RECOVERY.groupNoticesMs + Math.random() * RECOVERY.reconnectSpreadMs);

  const listener = {
    onMessage: (event: string, payload: unknown) => {
      if (event !== "table_changed") return;
      const table = tableIn(payload);
      changedTables.add(table);
      notices.within(RECOVERY.groupNoticesMs);
      if (isShownByServerPages(table)) serverPage.refreshSoon();
    },
    onRecover: (isReconnect: boolean) => (isReconnect ? recoverAfterReconnect() : recoverSoon()),
  };

  const stops = [
    subscribeToBroadcast(PUBLIC_TOPIC, listener),
    subscribeToBroadcast(personalTopic, listener),
    focusManager.subscribe((isFocused) => {
      if (isFocused) recoverSoon();
    }),
    onlineManager.subscribe((isOnline) => {
      if (isOnline) recoverAfterReconnect();
    }),
    notices.cancel,
    recovery.cancel,
    serverPage.stop,
  ];
  return () => {
    hasStopped = true;
    stops.forEach((stop) => stop());
  };
}

export function LiveUpdates(): null {
  const queryClient = useQueryClient();
  const { refresh } = useRouter();
  useEffect(() => listen(queryClient, refresh), [queryClient, refresh]);
  return null;
}
