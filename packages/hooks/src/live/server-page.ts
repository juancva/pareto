"use client";

import { focusManager, onlineManager } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { SERVER_PAGE_REFRESH_MS } from "../reads/server-read";
import { RECOVERY } from "./recovery-timing";

export function useRefreshServerPage(): () => void {
  const { refresh } = useRouter();
  return refresh;
}

export function keepServerPageCurrent(refresh: () => void) {
  let waitingForTheCache: ReturnType<typeof setTimeout> | undefined;

  const refreshIfVisible = () => {
    if (focusManager.isFocused() && onlineManager.isOnline()) refresh();
  };
  const timedRefresh = setInterval(refreshIfVisible, SERVER_PAGE_REFRESH_MS);

  return {
    refreshSoon: () => {
      clearTimeout(waitingForTheCache);
      waitingForTheCache = setTimeout(refreshIfVisible, RECOVERY.serverCacheClearsInMs);
    },
    stop: () => {
      clearTimeout(waitingForTheCache);
      clearInterval(timedRefresh);
    },
  };
}
