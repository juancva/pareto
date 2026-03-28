"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";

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
