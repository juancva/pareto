"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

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
      console.error("[recordConsent] RPC error:", error.message);
      return { success: false, error: "Failed to record consent" };
    }

    return { success: true };
  } catch (err) {
    console.error("[recordConsent] Unexpected error:", err);
    return { success: false, error: "An unexpected error occurred" };
  }
}
