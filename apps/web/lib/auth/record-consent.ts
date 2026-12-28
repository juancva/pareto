import "server-only";

import { errorDetail } from "@repo/db/errors";
import {
  readCurrentDocuments,
  versionsOf,
  type LegalDocument,
} from "@/lib/legal/published-documents";
import { logVisitorError } from "@/lib/logging/log-visitor-error";
import { getClientIp } from "@/lib/security/client-ip";
import { createServiceClient } from "@/lib/supabase/service";

type ConsentSource = "auth/callback" | "action.auth.record_consent";

interface ShownConsent {
  source: ConsentSource;
  shownVersions: string | undefined;
  userId: string | undefined;
  requestHeaders: Headers;
  keepPending?: (documents: LegalDocument[]) => Promise<LegalDocument[]>;
}

function loggableVersions(shownVersions: string | undefined): string {
  if (!shownVersions) return "none";
  return /^\d{1,9}(,\d{1,9}){0,9}$/.test(shownVersions) ? shownVersions : "unreadable";
}

export function reportLostConsent(
  requestHeaders: Headers,
  source: ConsentSource,
  context: Record<string, unknown>,
): void {
  void logVisitorError(requestHeaders, source, "The consent was not recorded", context, {
    alert: true,
  });
}

async function writeConsent(
  userId: string,
  { documentType, documentVersion }: LegalDocument,
  requestHeaders: Headers,
): Promise<void> {
  const { error } = await createServiceClient().rpc("record_consent", {
    p_user_id: userId,
    p_document_type: documentType,
    p_document_version: documentVersion,
    p_ip_address: getClientIp(requestHeaders) ?? undefined,
    p_user_agent: (requestHeaders.get("user-agent") ?? "").slice(0, 512) || undefined,
  });
  if (error) throw error;
}

export async function recordShownConsent({
  source,
  shownVersions,
  userId,
  requestHeaders,
  keepPending = async (documents) => documents,
}: ShownConsent): Promise<"unexpected" | null> {
  try {
    const current = await readCurrentDocuments();
    if (!current && !shownVersions) return null;

    const pending = current && (await keepPending(current));
    if (pending?.length === 0) return null;

    if (!pending || !userId || shownVersions !== versionsOf(current)) {
      reportLostConsent(requestHeaders, source, {
        hasSession: Boolean(userId),
        versions: loggableVersions(shownVersions),
      });
      return "unexpected";
    }

    let failure: "unexpected" | null = null;
    for (const document of pending) {
      await writeConsent(userId, document, requestHeaders).catch((error: unknown) => {
        failure = "unexpected";
        reportLostConsent(requestHeaders, source, {
          documentType: document.documentType,
          error: errorDetail(error).message,
        });
      });
    }
    return failure;
  } catch (error) {
    reportLostConsent(requestHeaders, source, { error: errorDetail(error).message });
    return "unexpected";
  }
}
