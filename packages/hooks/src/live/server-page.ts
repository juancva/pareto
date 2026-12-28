"use client";

import { focusManager, onlineManager } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { SERVER_PAGE_REFRESH_MS } from "../reads/server-read";
import { RECOVERY } from "./recovery-timing";

export function useRefreshServerPage(): () => void {
  const { refresh } = useRouter();
  return refresh;
}

const LIGHT_ADDRESS = "/favicon.ico";

async function serverAnswers(): Promise<boolean> {
  try {
    const { status } = await fetch(LIGHT_ADDRESS, { method: "HEAD", cache: "no-store" });
    return status < 500;
  } catch {
    return false;
  }
}

export function keepServerPageCurrent(refresh: () => void) {
  let waitingForTheCache: ReturnType<typeof setTimeout> | undefined;
  let hasStopped = false;

  const refreshWithoutLosingThePage = async () => {
    if (!focusManager.isFocused() || !onlineManager.isOnline()) return;
    if ((await serverAnswers()) && !hasStopped) refresh();
  };
  const refreshIfPossible = () => void refreshWithoutLosingThePage();
  const timedRefresh = setInterval(refreshIfPossible, SERVER_PAGE_REFRESH_MS);

  return {
    refreshSoon: () => {
      clearTimeout(waitingForTheCache);
      waitingForTheCache = setTimeout(refreshIfPossible, RECOVERY.serverCacheClearsInMs);
    },
    stop: () => {
      hasStopped = true;
      clearTimeout(waitingForTheCache);
      clearInterval(timedRefresh);
    },
  };
}
