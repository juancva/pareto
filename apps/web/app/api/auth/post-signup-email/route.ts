export const runtime = "nodejs";

import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { logError } from "@/lib/logging";
import { sendEmail } from "@/lib/email";
import { getBrand } from "@/lib/email/get-brand";
import { WelcomeEmail, welcomeSubject } from "@/lib/email/templates/welcome";
import { render } from "@react-email/render";
import React from "react";

const SOURCE = "api/auth/post-signup-email";

const WELCOME_RATE_LIMIT = { maxRequests: 5, windowSeconds: 60 };

function json<T extends Record<string, unknown>>(
  body: T,
  status: number,
  extraHeaders?: Record<string, string>,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Content-Type": "application/json", ...extraHeaders },
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  const authHeader = req.headers.get("Authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length)
    : undefined;

  const {
    data: { user },
  } = await supabase.auth.getUser(bearerToken);

  if (!user) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const rl = checkRateLimit(`welcome-email:${user.id}`, WELCOME_RATE_LIMIT);
  if (!rl.allowed) {
    return json({ ok: false, error: "Too many requests. Please try again later." }, 429, {
      "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
      "X-RateLimit-Remaining": "0",
      "X-RateLimit-Reset": String(Math.ceil(rl.resetAt / 1000)),
    });
  }

  const serviceClient = createServiceClient();

  try {
    const { data: alreadySent, error: preCheckError } = await serviceClient.rpc(
      "has_welcome_email",
      { p_user_id: user.id },
    );
    if (preCheckError) {
      void logError(SOURCE, "has_welcome_email RPC error", {
        user_id: user.id,
        error: preCheckError.message,
      });
    } else if (alreadySent) {
      return json({ ok: true, skipped: true }, 200);
    }
  } catch (err) {
    void logError(SOURCE, "has_welcome_email threw", {
      user_id: user.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  try {
    const { data: welcomeEnabled, error: flagError } = await serviceClient.rpc(
      "get_notification_flag",
      { p_key: "email_welcome_enabled" },
    );
    if (flagError) {
      void logError(SOURCE, "get_notification_flag RPC error", {
        user_id: user.id,
        error: flagError.message,
      });
    } else if (welcomeEnabled === false) {
      return json({ ok: true, skipped: true }, 200);
    }
  } catch (err) {
    void logError(SOURCE, "get_notification_flag threw", {
      user_id: user.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  let brand: Awaited<ReturnType<typeof getBrand>>;
  try {
    brand = await getBrand();
  } catch (err) {
    void logError(SOURCE, "getBrand failed", {
      user_id: user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return json({ ok: false, error: "Email service configuration error." }, 500);
  }

  const subject = welcomeSubject(brand.appName);
  const userName: string | undefined =
    typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : undefined;

  const reactElement = React.createElement(WelcomeEmail, {
    appName: brand.appName,
    supportEmail: brand.supportEmail || undefined,
    dashboardUrl: brand.dashboardUrl,
    logoUrl: brand.logoUrl,
    postalAddress: brand.postalAddress,
    userName,
  });

  const text = await render(reactElement, { plainText: true });

  const result = await sendEmail({ to: user.email!, subject, react: reactElement, text });

  if (result.error) {
    // WHY: a failed welcome row would take the unique slot and block every retry.
    void logError(
      SOURCE,
      `sendEmail failed: ${result.error.code}`,
      {
        user_id: user.id,
        error_code: result.error.code,
        error_message: result.error.message,
      },
      { alert: true },
    );
    const status = result.error.code === "EMAIL_002" ? 502 : 500;
    return json({ ok: false, error: result.error.message }, status);
  }

  const providerId = result.data?.id ?? "unknown";

  try {
    const { error: logError_ } = await serviceClient.rpc("log_email", {
      p_to_email: user.email!,
      p_subject: subject,
      p_template: "welcome",
      p_provider_id: providerId,
      p_status: "sent",
      p_metadata: {},
      p_user_id: user.id,
    });

    if (logError_) {
      if ((logError_ as { code?: string }).code === "23505") {
        return json({ ok: true, skipped: true, provider_id: providerId }, 200);
      }
      void logError(SOURCE, "log_email RPC error (non-23505)", {
        user_id: user.id,
        error: logError_.message,
      });
    }
  } catch (err) {
    void logError(SOURCE, "log_email threw", {
      user_id: user.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  return json({ ok: true, provider_id: providerId }, 200);
}
