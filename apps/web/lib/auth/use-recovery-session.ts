"use client";

import { useEffect, useState } from "react";
import type { ParetoClient } from "@repo/db/types";
import { createClient } from "@repo/db";
import { toAppError, type AppError, type AppErrorCode } from "@repo/db/errors";
import { reportFailure } from "@/lib/errors/report-failure";

const LINK_NOT_CHECKED: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "network",
  "unavailable",
  "rate_limited",
]);

export interface RecoverySession {
  hasSession: boolean | null;
  failure: AppError | null;
}

function recoveryTokensInHash(): { access_token: string; refresh_token: string } | null {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  if (!access_token || !refresh_token || params.get("type") !== "recovery") return null;
  return { access_token, refresh_token };
}

function throwIfLinkNotChecked(error: unknown): void {
  const failure = toAppError(error);
  if (LINK_NOT_CHECKED.has(failure.code)) throw failure;
}

async function adoptHashSession(supabase: ParetoClient): Promise<boolean> {
  const tokens = recoveryTokensInHash();
  if (!tokens) return false;
  const { error } = await supabase.auth.setSession(tokens);
  if (error) {
    throwIfLinkNotChecked(error);
    return false;
  }
  window.history.replaceState(null, "", window.location.pathname);
  return true;
}

export function useRecoverySession(cameViaRecovery: boolean): RecoverySession {
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [failure, setFailure] = useState<AppError | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (cameViaRecovery && session)) {
        setHasSession(true);
      } else if (event === "SIGNED_OUT") {
        setHasSession(false);
      }
    });

    adoptHashSession(supabase)
      .then(async (adopted) => {
        if (adopted) return setHasSession(true);
        const { error } = await supabase.auth.getSession();
        if (error) throwIfLinkNotChecked(error);
        setHasSession((current) => current ?? false);
      })
      .catch((error: unknown) => setFailure(reportFailure("recovery-session", error)));

    return () => subscription.unsubscribe();
  }, [cameViaRecovery]);

  return { hasSession, failure };
}
