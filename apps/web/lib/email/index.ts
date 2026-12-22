import "server-only";

import type { ReactElement } from "react";

import { env } from "@/lib/env";
import { logError, logIntegration } from "@/lib/logging";

export type SendEmailOptions = {
  to: string | string[];
  subject: string;
  react: ReactElement;
  text?: string;
  from?: string;
  tags?: Array<{ name: string; value: string }>;
};

export type SendEmailResult = {
  data: { id: string } | null;
  error: { code: string; message: string } | null;
};

export async function sendEmail({
  to,
  subject,
  react,
  text,
  from: fromOverride,
  tags,
}: SendEmailOptions): Promise<SendEmailResult> {
  const fromEnv = env.RESEND_FROM_EMAIL;
  let from: string;
  if (fromOverride) {
    from = fromOverride;
  } else if (!fromEnv) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "RESEND_FROM_EMAIL is required in production. " +
          "Set it to your verified Resend sender address (e.g. 'App <noreply@yourdomain.com>').",
      );
    }
    console.warn(
      "[email] RESEND_FROM_EMAIL not set. Using dev placeholder <noreply@localhost>. " +
        "Set RESEND_FROM_EMAIL in .env.local for accurate dev logs.",
    );
    from = "App <noreply@localhost>";
  } else {
    from = fromEnv;
  }
  const recipients = (Array.isArray(to) ? to : [to]).filter(
    (r) => typeof r === "string" && r.trim().length > 0,
  );

  if (recipients.length === 0) {
    void logError("email", "sendEmail called with empty recipients", { subject });
    return {
      data: null,
      error: { code: "EMAIL_003", message: "Invalid recipient." },
    };
  }

  if (env.LOCAL_EMAIL_CAPTURE === "true") {
    const devId = `mailpit_${Date.now()}`;
    try {
      const { renderToStaticMarkup } = await import("react-dom/server");
      const htmlBody = renderToStaticMarkup(react);

      const nodemailer = await import("nodemailer");
      const transporter = nodemailer.default.createTransport({
        host: "127.0.0.1",
        port: 54325,
        secure: false,
        auth: undefined,
      });

      await transporter.sendMail({
        from,
        to: recipients,
        subject,
        html: htmlBody,
      });

      void logIntegration({
        service: "mailpit",
        direction: "outbound",
        statusCode: 200,
        requestSummary: `Send email to ${recipients.join(", ")}: ${subject}`,
        responseSummary: `id=${devId}`,
        durationMs: 0,
      });

      return { data: { id: devId }, error: null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void logError("email", `Mailpit send failed: ${msg}`, { to: recipients, subject });
      return {
        data: null,
        error: { code: "EMAIL_002", message: "Email service temporarily unavailable." },
      };
    }
  }

  const apiKey = env.RESEND_API_KEY;

  if (!apiKey) {
    const devId = `dev_${Date.now()}`;
    console.info("[email] Dev fallback (no RESEND_API_KEY):", {
      from,
      to: recipients,
      subject,
      component: typeof react.type === "function" ? react.type.name : "Unknown",
    });
    void logIntegration({
      service: "resend-dev",
      direction: "outbound",
      statusCode: 200,
      requestSummary: `Send email to ${recipients.join(", ")}: ${subject}`,
      responseSummary: `id=${devId}`,
      durationMs: 0,
    });
    return { data: { id: devId }, error: null };
  }

  const startTime = Date.now();

  try {
    const { Resend } = await import("resend");
    const resend = new Resend(apiKey);

    const { data, error } = await resend.emails.send({
      from,
      to: recipients,
      subject,
      react,
      text,
      tags,
    });

    const durationMs = Date.now() - startTime;

    if (error) {
      void logError(
        "email",
        `Resend API error: ${error.message}`,
        { to: recipients, subject },
        { alert: true },
      );
      void logIntegration({
        service: "resend",
        direction: "outbound",
        statusCode: 400,
        requestSummary: `Send email to ${recipients.join(", ")}: ${subject}`,
        responseSummary: error.message,
        durationMs,
      });
      return {
        data: null,
        error: { code: "EMAIL_001", message: "Email could not be sent. Please try again." },
      };
    }

    void logIntegration({
      service: "resend",
      direction: "outbound",
      statusCode: 200,
      requestSummary: `Send email to ${recipients.join(", ")}: ${subject}`,
      responseSummary: `id=${data?.id ?? "unknown"}`,
      durationMs,
    });

    return { data: { id: data?.id ?? "unknown" }, error: null };
  } catch (err) {
    const durationMs = Date.now() - startTime;

    void logError(
      "email",
      `Resend send exception: ${err instanceof Error ? err.message : String(err)}`,
      { to: recipients, subject },
      { alert: true },
    );
    void logIntegration({
      service: "resend",
      direction: "outbound",
      statusCode: 500,
      requestSummary: `Send email to ${recipients.join(", ")}: ${subject}`,
      responseSummary: err instanceof Error ? err.message : String(err),
      durationMs,
    });

    return {
      data: null,
      error: { code: "EMAIL_002", message: "Email service temporarily unavailable." },
    };
  }
}
