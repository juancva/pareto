"use server";

import { headers } from "next/headers";
import { z } from "zod/v4";
import { createClient } from "@/lib/supabase/server";
import { logError, logAudit, logAnalytics } from "@/lib/logging";
import {
  AUDIT_ACTIONS,
  AUTH_EVENT_ACTIONS,
  ENTITY_TYPES,
  type AuthEventAction,
} from "@/lib/audit/types";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { currentDocuments } from "@/lib/auth/current-versions";
import { writeConsent } from "@/lib/auth/record-consent";
import type { ConsentDocumentType } from "@repo/types/auth";

const consentDocumentTypeSchema = z.enum(["terms_of_service", "privacy_policy"]);

const authEventTypeSchema = z.enum([...AUTH_EVENT_ACTIONS] as [
  AuthEventAction,
  ...AuthEventAction[],
]);

const ANALYTICS_EVENTS: ReadonlySet<AuthEventAction> = new Set<AuthEventAction>([
  AUDIT_ACTIONS.SIGNUP,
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

    const userId = data.user.id;
    void logAudit({ userId, action: parsed.data, entityType: ENTITY_TYPES.AUTH });
    if (ANALYTICS_EVENTS.has(parsed.data)) {
      void logAnalytics({ eventName: parsed.data, userId });
    }
  } catch (err) {
    void logError("logAuthEvent", err instanceof Error ? err.message : String(err), {
      received: typeof type,
    });
  }
}

export async function recordConsent(documentType: ConsentDocumentType, documentVersion: string) {
  const type = consentDocumentTypeSchema.safeParse(documentType);
  const isCurrent = currentDocuments().some(
    (current) => current.documentType === type.data && current.documentVersion === documentVersion,
  );
  if (!type.success || !isCurrent) {
    return actionFail("invalid_input");
  }

  return withAction("auth.record_consent", { guard: "active" }, async ({ user }) => {
    const { error } = await writeConsent(
      { userId: user.id, documentType: type.data, documentVersion },
      await headers(),
    );
    if (error) throw error;
    return null;
  });
}
