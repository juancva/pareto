"use server";

import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";

/* ------------------------------------------------------------------ */
/*  Typed invoker                                                      */
/* ------------------------------------------------------------------ */

interface EdgeFunctionResponse<T> {
  data: T | null;
  error: { code: string; message: string } | null;
}

/**
 * Invoke a Supabase Edge Function with typed response.
 *
 * Uses the server Supabase client (proxy.ts refreshes the session,
 * so no manual token refresh needed on the Next.js side).
 *
 * Returns a RORO envelope: { data, error }. Never throws.
 *
 * NOTE: This is a Server Action that proxies to Edge Functions.
 * For mobile-compatible flows, call Edge Functions directly from
 * the client via supabase.functions.invoke(). This wrapper exists
 * for web-only admin/server flows where the server client is needed.
 *
 * @example
 * const { data, error } = await invokeEdgeFunction<{ url: string }>(
 *   "generate-upload-url",
 *   { fileName: "report.pdf" },
 * );
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- SSoT array; AllowedFunction type is derived from it
const ALLOWED_FUNCTIONS = ["generate-upload-url"] as const;
type AllowedFunction = (typeof ALLOWED_FUNCTIONS)[number];

export async function invokeEdgeFunction<T>(
  functionName: AllowedFunction,
  body?: Record<string, unknown>,
): Promise<EdgeFunctionResponse<T>> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      data: null,
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    };
  }

  const { data, error } = await supabase.functions.invoke(functionName, {
    body: body ?? {},
  });

  if (error) {
    logError("invokeEdgeFunction", error.message, {
      functionName,
      status: error.context?.status,
    });
    return {
      data: null,
      error: {
        code: "EDGE_INVOKE_ERROR",
        message: "Edge function request failed. Please try again.",
      },
    };
  }

  // Runtime shape check: Edge Functions may return unwrapped data
  if (!data || typeof data !== "object" || !("data" in data)) {
    // Check if it is an error-only response (no "data" key but has "error" key)
    if (data && typeof data === "object" && "error" in data) {
      const errObj = data as Record<string, unknown>;
      const rawFull = typeof errObj.error === "string" ? errObj.error : "Unknown edge error";
      const rawMessage = rawFull.slice(0, 500);
      logError("invokeEdgeFunction.responseError", rawMessage, {
        functionName,
      });
      return {
        data: null,
        error: {
          code: "EDGE_RESPONSE_ERROR",
          message: "Edge function returned an error. Please try again.",
        },
      };
    }
    return { data: data as T, error: null };
  }

  return data as EdgeFunctionResponse<T>;
}
