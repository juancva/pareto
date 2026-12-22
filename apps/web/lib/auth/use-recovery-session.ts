"use client";

import { useEffect, useState } from "react";
import type { ParetoClient } from "@repo/db/types";
import { createClient } from "@repo/db";

function recoveryTokensInHash(): { access_token: string; refresh_token: string } | null {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  if (!access_token || !refresh_token || params.get("type") !== "recovery") return null;
  return { access_token, refresh_token };
}

async function adoptHashSession(supabase: ParetoClient): Promise<boolean> {
  const tokens = recoveryTokensInHash();
  if (!tokens) return false;
  const { error } = await supabase.auth.setSession(tokens);
  if (error) return false;
  window.history.replaceState(null, "", window.location.pathname);
  return true;
}

export function useRecoverySession(cameViaRecovery: boolean): boolean | null {
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (cameViaRecovery && session)) {
        setHasSession(true);
      } else if (event === "SIGNED_OUT" || (!session && event === "INITIAL_SESSION")) {
        setHasSession(false);
      }
    });

    void adoptHashSession(supabase).then(async (adopted) => {
      if (adopted) return setHasSession(true);
      await supabase.auth.getSession();
      setHasSession((current) => current ?? false);
    });

    return () => subscription.unsubscribe();
  }, [cameViaRecovery]);

  return hasSession;
}
