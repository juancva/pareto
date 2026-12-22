import "server-only";

import { createHmac, randomUUID } from "node:crypto";

import { env } from "@/lib/env";

interface WelcomeEmailResponse {
  data: { sent: boolean } | null;
  error: { code: string } | null;
}

function signStandardWebhook(body: string, secret: string): Record<string, string> {
  const id = `msg_${randomUUID()}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = Buffer.from(secret.replace(/^(v1,)?whsec_/, ""), "base64");
  const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return {
    "webhook-id": id,
    "webhook-timestamp": timestamp,
    "webhook-signature": `v1,${signature}`,
  };
}

export async function requestWelcomeEmail(userId: string): Promise<{ sent: boolean }> {
  const secret = env.SEND_EMAIL_HOOK_SECRET;
  if (!secret) throw new Error("SEND_EMAIL_HOOK_SECRET is not set, so no welcome email goes out");

  const body = JSON.stringify({ user_id: userId });
  const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/send-welcome-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...signStandardWebhook(body, secret) },
    body,
  });
  const answer: WelcomeEmailResponse | null = await res.json().catch(() => null);
  if (!res.ok || !answer?.data) {
    throw new Error(`send-welcome-email answered ${res.status} ${answer?.error?.code ?? ""}`);
  }
  return answer.data;
}
