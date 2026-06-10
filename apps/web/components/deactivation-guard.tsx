"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@repo/db";
import { useProfile } from "@repo/hooks";
import { toast } from "@/components/ui/sonner";
import { reportError } from "@/lib/observability";

/**
 * Real-time kick for deactivated users. Reads the canonical profile hook
 * (useProfile already subscribes to the user:{uid}:profile broadcast via
 * useRealtimeProfile), so when an admin deactivates the user the broadcast
 * invalidates the profile cache, the refetch returns is_active=false, and this
 * component reacts immediately instead of waiting for the next server action
 * (the lazy redirect in proxy.ts/requireActiveUser).
 *
 * No own realtime subscription: the freshness is the entity hook's job
 * (entity-hook-ssot). This component is the web-specific KICK (toast + signOut
 * + hard redirect); mobile gets its own equivalent.
 *
 * Realtime can miss the is_active flip if the tab is offline or asleep at that
 * exact moment, so the hook also polls while the tab is focused and always
 * refetches on refocus (pollIntervalMs). Server-side requireActiveUser + RLS
 * remain the true boundary; this whole component is a UX accelerator.
 *
 * Mounts once in (app)/layout. Renders nothing.
 */
const DEACTIVATION_POLL_MS = 10_000;

export function DeactivationGuard() {
  const { data: profile } = useProfile({ pollIntervalMs: DEACTIVATION_POLL_MS });
  // Guards re-runs WITHIN this mount (a late cache update re-firing the effect
  // before navigation tears the page down). It is per-mount, so it does not
  // latch across a remount; the cross-mount case is handled by the hard
  // navigation below, which destroys the page on the first fire.
  const kicked = useRef(false);

  useEffect(() => {
    if (kicked.current) return;
    // Only act on a definitive false. undefined = still loading; true = active.
    if (profile?.isActive !== false) return;
    kicked.current = true;

    const supabase = createClient();
    // Floating notice on the way out; the /login blocking screen
    // (BLOCKING_REASONS) explains the why in full once we land there.
    toast.error("Your account has been deactivated. Signing you out.");

    // signOut clears the client session; SIGNED_OUT then tears down the
    // realtime channel in useRealtimeProfile. We do a full navigation (not
    // router.replace) to drop any stale client cache and land on the public
    // login route with a clean slate. The redirect runs even if signOut fails
    // (network): the server boundary (requireActiveUser + RLS) already denies
    // the deactivated user, so a failed client sign-out is not a security gap.
    void supabase.auth
      .signOut()
      .catch((err: unknown) => {
        reportError(err, { source: "deactivation-guard" });
      })
      .finally(() => {
        window.location.replace("/login?reason=deactivated");
      });
  }, [profile?.isActive]);

  return null;
}
