"use server";

import { headers } from "next/headers";
import { z } from "zod/v4";
import { logError } from "@/lib/logging";
import { getClientIp } from "@/lib/security/client-ip";
import { checkRateLimit } from "@/lib/security/rate-limit";

const BROWSER_FAILURE_LIMIT = { maxRequests: 20, windowSeconds: 60 };

const browserFailureSchema = z.object({
  source: z.string().max(100),
  code: z.string().max(50),
  message: z.string().max(500),
  providerCode: z.string().max(100).optional(),
  reference: z
    .string()
    .regex(/^\w{1,20}$/)
    .optional(),
});

export type BrowserFailure = z.infer<typeof browserFailureSchema>;

export async function logBrowserFailure(raw: BrowserFailure): Promise<void> {
  const parsed = browserFailureSchema.safeParse(raw);
  if (!parsed.success) return;

  const ip = getClientIp(await headers()) ?? "unknown";
  if (!checkRateLimit(`browser-failure:${ip}`, BROWSER_FAILURE_LIMIT).allowed) return;

  const { source, message, ...context } = parsed.data;
  await logError(`browser/${source}`, message, context);
}
