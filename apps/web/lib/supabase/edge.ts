"use server";

import { createClient } from "@/lib/supabase/server";

/* ------------------------------------------------------------------ */
/*  Error class                                                        */
/* ------------------------------------------------------------------ */

export class EdgeFunctionError extends Error {
  constructor(
    public readonly functionName: string,
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "EdgeFunctionError";
  }
}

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
 * @example
 * const { data, error } = await invokeEdgeFunction<{ url: string }>(
 *   "generate-upload-url",
 *   { fileName: "report.pdf" },
 * );
 */
export async function invokeEdgeFunction<T>(
  functionName: string,
  body?: Record<string, unknown>,
): Promise<EdgeFunctionResponse<T>> {
  const supabase = await createClient();

  const { data, error } = await supabase.functions.invoke(functionName, {
    body: body ?? {},
  });

  if (error) {
    console.error(`[EdgeFunction] ${functionName} failed:`, error.message, error.context?.status);
    return {
      data: null,
      error: {
        code: "EDGE_INVOKE_ERROR",
        message: "Edge function request failed. Please try again.",
      },
    };
  }

  const response = data as EdgeFunctionResponse<T>;
  return response;
}
