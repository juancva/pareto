"use client";

import { focusManager, onlineManager, type QueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createClient } from "@repo/db";
import { SESSION_ENDED, toAppError } from "@repo/db/errors";

import { profileQueryOptions } from "../queries/profile";
import { readForServerPage, SERVER_PAGE_REFRESH_MS } from "../reads/server-read";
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

async function supabaseAnswersWhatThePageNeeds(queryClient: QueryClient): Promise<boolean> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getSession();
  if (error) return false;
  if (!data.session) {
    const visitorRead = await readForServerPage(supabase, "get_public_app_settings");
    return !visitorRead.error;
  }
  const profile = profileQueryOptions(supabase);
  await queryClient.invalidateQueries({ queryKey: profile.queryKey, refetchType: "none" });
  try {
    return (await queryClient.fetchQuery(profile)) !== null;
  } catch (failure) {
    return SESSION_ENDED.has(toAppError(failure).code);
  }
}

export function keepServerPageCurrent(queryClient: QueryClient, refresh: () => void) {
  let waitingForTheCache: ReturnType<typeof setTimeout> | undefined;
  let hasStopped = false;

  const refreshWithoutLosingThePage = async () => {
    if (!focusManager.isFocused() || !onlineManager.isOnline()) return;
    if (!(await serverAnswersFromThisBuild()) || hasStopped) return;
    if ((await supabaseAnswersWhatThePageNeeds(queryClient)) && !hasStopped) refresh();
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
