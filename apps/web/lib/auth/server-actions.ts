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
import { getClientIp } from "@/lib/security/client-ip";
import type { ConsentDocumentType } from "@repo/types/auth";

const consentDocumentTypeSchema = z.enum(["terms_of_service", "privacy_policy"]);
const consentVersionSchema = z.string().min(1).max(50);

const authEventTypeSchema = z.enum([...AUTH_EVENT_ACTIONS] as [
  AuthEventAction,
  ...AuthEventAction[],
]);

const ANALYTICS_EVENTS: ReadonlySet<AuthEventAction> = new Set<AuthEventAction>([
  AUDIT_ACTIONS.LOGIN,
  AUDIT_ACTIONS.SIGNUP,
]);

export async function logAuthEvent(type: unknown): Promise<void> {
  const parsed = authEventTypeSchema.safeParse(type);
  if (!parsed.success) {
    void logError("logAuthEvent", "invalid_input", { received: typeof type });
    return;
  }
  const eventType = parsed.data;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    const userId = data.user?.id ?? null;

    if (userId) {
      void logAudit({ userId, action: eventType, entityType: ENTITY_TYPES.AUTH });
    }
    if (ANALYTICS_EVENTS.has(eventType)) {
      void logAnalytics({ eventName: eventType, userId: userId ?? undefined });
    }
  } catch (err) {
    logError("logAuthEvent", err instanceof Error ? err.message : String(err), {
      type: eventType,
    });
  }
}

export async function recordConsent(documentType: ConsentDocumentType, documentVersion: string) {
  const parsedType = consentDocumentTypeSchema.safeParse(documentType);
  if (!parsedType.success) return actionFail("invalid_input", "Invalid document type");

  const parsedVersion = consentVersionSchema.safeParse(documentVersion);
  if (!parsedVersion.success) return actionFail("invalid_input", "Invalid document version");

  return withAction("auth.record_consent", { guard: "auth" }, async ({ supabase }) => {
    const headerStore = await headers();
    const ipAddress = getClientIp(headerStore);
    const userAgent = (headerStore.get("user-agent") ?? "").slice(0, 512) || null;

    const { error } = await supabase.rpc("record_consent", {
      p_document_type: parsedType.data,
      p_document_version: parsedVersion.data,
      p_ip_address: ipAddress ?? undefined,
      p_user_agent: userAgent ?? undefined,
    });
    if (error) throw error;
    return null;
  });
}
