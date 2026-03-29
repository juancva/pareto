/**
 * Resend wrapper for Deno Edge Functions.
 * Same pattern as lib/email/ but for the Deno runtime (cannot import from lib/).
 */
import { Resend } from "npm:resend@6";

export type SendEmailParams = {
  to: string | string[];
  subject: string;
  html: string;
  tags?: Array<{ name: string; value: string }>;
};

export type SendEmailResult = {
  data: { id: string } | null;
  error: { code: string; message: string } | null;
};

/**
 * Sends an email via Resend from an Edge Function.
 * Returns { data, error } envelope.
 */
export async function sendEmail({
  to,
  subject,
  html,
  tags,
}: SendEmailParams): Promise<SendEmailResult> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL") ?? "App <noreply@example.com>";
  const recipients = Array.isArray(to) ? to : [to];

  if (!apiKey) {
    console.info("[email] Dev fallback (no RESEND_API_KEY):", {
      from,
      to: recipients,
      subject,
    });
    return { data: { id: `dev_${Date.now()}` }, error: null };
  }

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from,
      to: recipients,
      subject,
      html,
      tags,
    });

    if (error) {
      return {
        data: null,
        error: { code: "EMAIL_001", message: error.message },
      };
    }

    return { data: { id: data!.id }, error: null };
  } catch (err) {
    return {
      data: null,
      error: {
        code: "EMAIL_002",
        message: err instanceof Error ? err.message : String(err),
      },
    };
  }
}
