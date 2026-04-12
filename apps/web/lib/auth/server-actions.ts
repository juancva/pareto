"use server";

import { headers } from "next/headers";
import { z } from "zod/v4";
import { createClient } from "@/lib/supabase/server";
import { logError, logAudit, logAnalytics } from "@/lib/logging";
import type { ConsentDocumentType } from "@blueprint/types/auth";

/** Runtime validation for consent document types. SSoT: DB CHECK constraint. */
const consentDocumentTypeSchema = z.enum(["terms_of_service", "privacy_policy"]);
const consentVersionSchema = z.string().min(1).max(50);

/** Auth events that produce audit trail entries */
type AuthEventType =
  | "login"
  | "signup"
  | "password_reset_requested"
  | "password_reset_completed"
  | "password_changed"
  | "email_change_requested"
  | "sessions_revoked"
  | "magic_link_request";

const ANALYTICS_EVENTS: ReadonlySet<AuthEventType> = new Set(["login", "signup"]);

/**
 * Records an auth event in audit_logs and analytics_events (login/signup only).
 * Resolves userId server-side from the session cookie (no client-controlled input).
 * Pre-auth events (password_reset_requested) log with null userId, which is expected.
 */
export async function logAuthEvent(type: AuthEventType): Promise<void> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    const userId = data.user?.id ?? null;

    if (userId) {
      void logAudit({ userId, action: type, entityType: "auth" });
    }
    if (ANALYTICS_EVENTS.has(type)) {
      void logAnalytics({ eventName: type, userId: userId ?? undefined });
    }
  } catch (err) {
    logError("logAuthEvent", err instanceof Error ? err.message : String(err), { type });
  }
}

/**
 * Records user consent for a legal document (terms of service or privacy policy).
 * Uses server-side headers for real IP and user-agent (not spoofable from client).
 */
export async function recordConsent(
  documentType: ConsentDocumentType,
  documentVersion: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const parsedType = consentDocumentTypeSchema.safeParse(documentType);
    if (!parsedType.success) {
      return { success: false, error: "Invalid document type" };
    }
    const parsedVersion = consentVersionSchema.safeParse(documentVersion);
    if (!parsedVersion.success) {
      return { success: false, error: "Invalid document version" };
    }

    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const headerStore = await headers();

    const ipAddress =
      headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      headerStore.get("x-real-ip") ??
      null;
    const userAgent = (headerStore.get("user-agent") ?? "").slice(0, 512) || null;

    const { error } = await supabase.rpc("record_consent", {
      p_document_type: parsedType.data,
      p_document_version: parsedVersion.data,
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
