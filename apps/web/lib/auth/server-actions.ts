"use server";

import { headers } from "next/headers";
import { z } from "zod/v4";
import { createClient } from "@/lib/supabase/server";
import { logError, logAudit } from "@/lib/logging";
import { AUTH_EVENT_ACTIONS, ENTITY_TYPES, type AuthEventAction } from "@/lib/audit/types";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { recordShownConsent } from "@/lib/auth/record-consent";
import { checkRateLimit } from "@/lib/security/rate-limit";

const AUTH_EVENT_LIMIT = { maxRequests: 10, windowSeconds: 60 };

const authEventTypeSchema = z.enum([...AUTH_EVENT_ACTIONS] as [
  AuthEventAction,
  ...AuthEventAction[],
]);

export async function logAuthEvent(type: unknown): Promise<void> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;

    const parsed = authEventTypeSchema.safeParse(type);
    if (!parsed.success) {
      void logError("logAuthEvent", "invalid_input", { received: typeof type });
      return;
    }

    const key = `auth-event:${data.user.id}:${parsed.data}`;
    if (!checkRateLimit(key, AUTH_EVENT_LIMIT).allowed) return;

    void logAudit({ userId: data.user.id, action: parsed.data, entityType: ENTITY_TYPES.AUTH });
  } catch (err) {
    void logError("logAuthEvent", err instanceof Error ? err.message : String(err), {
      received: typeof type,
    });
  }
}

export async function recordConsent(shownVersions: unknown) {
  return withAction("auth.record_consent", { guard: "active" }, async ({ user }) => {
    const failure = await recordShownConsent({
      source: "action.auth.record_consent",
      shownVersions: typeof shownVersions === "string" ? shownVersions : undefined,
      userId: user.id,
      requestHeaders: await headers(),
    });
    return failure && actionFail(failure);
  });
}
