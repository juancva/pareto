export const runtime = "nodejs";

import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { logError } from "@/lib/logging";
import { requestWelcomeEmail } from "@/lib/email/request-welcome-email";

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

  try {
    const { sent } = await requestWelcomeEmail(user.id);
    return json(sent ? { ok: true } : { ok: true, skipped: true }, 200);
  } catch (err) {
    void logError(
      SOURCE,
      err instanceof Error ? err.message : String(err),
      { user_id: user.id },
      { alert: true },
    );
    return json({ ok: false, error: "Email could not be sent. Please try again." }, 502);
  }
}
