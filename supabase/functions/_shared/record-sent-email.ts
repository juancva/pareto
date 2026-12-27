import { logger } from "./logger.ts";
import { createServiceClient } from "./supabase-client.ts";
import { writeInBackground } from "./write-in-background.ts";

export type SentEmail = {
  to: string;
  subject: string;
  template: string;
  providerId: string;
  userId?: string;
};

const ALREADY_RECORDED = "23505";

export function recordSentEmail(email: SentEmail): void {
  writeInBackground(
    (signal) =>
      createServiceClient()
        .rpc("log_email", {
          p_to_email: email.to,
          p_subject: email.subject,
          p_template: email.template,
          p_provider_id: email.providerId,
          p_user_id: email.userId,
        })
        .abortSignal(signal),
    ({ code, message }) => {
      if (code === ALREADY_RECORDED) return;
      logger.error("email-record", "a sent email could not be recorded", {
        template: email.template,
        error: message,
      });
    },
  );
}
