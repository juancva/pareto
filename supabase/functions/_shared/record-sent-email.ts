import { logger } from "./logger.ts";
import { createServiceClient } from "./supabase-client.ts";
import { writeInBackground } from "./write-in-background.ts";

export type SentEmail = {
  to: string;
  subject: string;
  template: string;
  providerId: string | null;
  userId?: string;
};

export function recordSentEmail(email: SentEmail): void {
  writeInBackground(
    (signal) =>
      createServiceClient()
        .rpc("log_email", {
          p_to_email: email.to,
          p_subject: email.subject,
          p_template: email.template,
          p_provider_id: email.providerId ?? undefined,
          p_user_id: email.userId,
        })
        .abortSignal(signal),
    ({ message }) => {
      logger.error("email-record", "a sent email could not be recorded", {
        template: email.template,
        error: message,
      });
    },
  );
}
