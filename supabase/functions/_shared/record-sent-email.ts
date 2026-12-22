import { logger } from "./logger.ts";
import { createServiceClient } from "./supabase-client.ts";

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

export type SentEmail = {
  to: string;
  subject: string;
  template: string;
  providerId: string;
  userId?: string;
};

const ALREADY_RECORDED = "23505";
const MAX_WAIT_MS = 2000;

export function recordSentEmail(email: SentEmail): void {
  EdgeRuntime.waitUntil(writeRecord(email));
}

async function writeRecord(email: SentEmail): Promise<void> {
  const reportFailure = (error: string) =>
    logger.error("email-record", "a sent email could not be recorded", {
      template: email.template,
      error,
    });
  try {
    const { error } = await createServiceClient()
      .rpc("log_email", {
        p_to_email: email.to,
        p_subject: email.subject,
        p_template: email.template,
        p_provider_id: email.providerId,
        p_user_id: email.userId,
      })
      .abortSignal(AbortSignal.timeout(MAX_WAIT_MS));
    if (error && error.code !== ALREADY_RECORDED) reportFailure(error.message);
  } catch (err) {
    reportFailure(err instanceof Error ? err.message : String(err));
  }
}
