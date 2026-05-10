"use server";

import { headers } from "next/headers";
import { z } from "zod/v4";
import { createClient } from "@/lib/supabase/server";
import { logError, logAudit, logAnalytics } from "@/lib/logging";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import type { ConsentDocumentType } from "@pareto/types/auth";

/** Runtime validation for consent document types. SSoT: DB CHECK constraint. */
const consentDocumentTypeSchema = z.enum(["terms_of_service", "privacy_policy"]);
const consentVersionSchema = z.string().min(1).max(50);

/** Auth events that produce audit trail entries */
const authEventTypeSchema = z.enum([
  "login",
  "signup",
  "password_reset_requested",
  "password_reset_completed",
  "password_changed",
  "password_reauth_failed",
  "password_signout_others_failed",
  "password_update_failed",
  "email_change_requested",
  "email_reauth_failed",
  "email_update_failed",
  "magic_link_request",
]);
type AuthEventType = z.infer<typeof authEventTypeSchema>;

const ANALYTICS_EVENTS: ReadonlySet<AuthEventType> = new Set<AuthEventType>(["login", "signup"]);

/**
 * Records an auth event in audit_logs and analytics_events (login/signup only).
 * Resolves userId server-side from the session cookie (no client-controlled input).
 * Pre-auth events (password_reset_requested) log with null userId, which is expected.
 *
 * Security: TypeScript-typed parameters are not enforced at the network boundary
 * (Server Action endpoint receives JSON). Zod validation rejects arbitrary action
 * strings before they pollute audit_logs.action and analytics_events.event_name.
 */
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
      void logAudit({ userId, action: eventType, entityType: "auth" });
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

/**
 * Records user consent for a legal document (terms of service or privacy policy).
 * Uses server-side headers for real IP and user-agent (not spoofable from client).
 */
export async function recordConsent(documentType: ConsentDocumentType, documentVersion: string) {
  const parsedType = consentDocumentTypeSchema.safeParse(documentType);
  if (!parsedType.success) return actionFail("invalid_input", "Invalid document type");

  const parsedVersion = consentVersionSchema.safeParse(documentVersion);
  if (!parsedVersion.success) return actionFail("invalid_input", "Invalid document version");

  return withAction("auth.record_consent", { guard: "auth" }, async ({ supabase }) => {
    const headerStore = await headers();
    const ipAddress =
      headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      headerStore.get("x-real-ip") ??
      null;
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
