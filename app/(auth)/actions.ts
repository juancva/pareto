"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { logError, logAudit, logAnalytics } from "@/lib/logging";

/** Auth events that produce audit trail entries */
type AuthEventType =
  | "login"
  | "signup"
  | "password_reset_requested"
  | "password_reset_completed"
  | "password_changed"
  | "email_change_requested"
  | "sessions_revoked";

const ANALYTICS_EVENTS: ReadonlySet<AuthEventType> = new Set(["login", "signup"]);

/**
 * Records an auth event in audit_logs (always) and analytics_events (login/signup only).
 * Fire-and-forget from the caller's perspective; errors are swallowed by lib/logging.
 */
export async function logAuthEvent(type: AuthEventType, userId: string | null): Promise<void> {
  if (userId) {
    void logAudit({ userId, action: type, entityType: "auth" });
  }
  if (ANALYTICS_EVENTS.has(type)) {
    void logAnalytics({ eventName: type, userId: userId ?? undefined });
  }
}

/**
 * Records user consent for a legal document (terms of service or privacy policy).
 * Uses server-side headers for real IP and user-agent (not spoofable from client).
 */
export async function recordConsent(
  documentType: "terms_of_service" | "privacy_policy",
  documentVersion: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const headerStore = await headers();

    const ipAddress =
      headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      headerStore.get("x-real-ip") ??
      null;
    const userAgent = headerStore.get("user-agent") ?? null;

    const { error } = await supabase.rpc("record_consent", {
      p_document_type: documentType,
      p_document_version: documentVersion,
      p_ip_address: ipAddress,
      p_user_agent: userAgent,
    });

    if (error) {
      logError("recordConsent", error.message, { documentType, documentVersion });
      return { success: false, error: "Failed to record consent" };
    }

    return { success: true };
  } catch (err) {
    logError("recordConsent", err instanceof Error ? err.message : String(err), {
      documentType,
      documentVersion,
    });
    return { success: false, error: "An unexpected error occurred" };
  }
}
