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

async function serverAnswersFromThisBuild(): Promise<boolean> {
  try {
    const { status, headers } = await fetch(LIGHT_ADDRESS, { method: "HEAD", cache: "no-store" });
    const serverBuild = headers.get("X-Build-Id");
    return status < 500 && (!serverBuild || serverBuild === process.env.NEXT_PUBLIC_BUILD_ID);
  } catch {
    return false;
  }
}

export function keepServerPageCurrent(refresh: () => void) {
  let waitingForTheCache: ReturnType<typeof setTimeout> | undefined;
  let hasStopped = false;

  const refreshWithoutLosingThePage = async () => {
    if (!focusManager.isFocused() || !onlineManager.isOnline()) return;
    if ((await serverAnswersFromThisBuild()) && !hasStopped) refresh();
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
