import type { NextRequest } from "next/server";
import { z } from "zod/v4";
import { toolbarPlace } from "@/lib/dev-toolbar/place";
import { TEST_USERS, type TestUser } from "@/lib/dev-toolbar/test-users";
import { env } from "@/lib/env";
import { failAction } from "@/lib/errors/fail-action";
import { logVisitorError } from "@/lib/logging/log-visitor-error";
import { createServiceClient } from "@/lib/supabase/service";

const SOURCE = "test-user-sign-in";
const NO_STORE = { headers: { "Cache-Control": "no-store" } };
const requestSchema = z.object({ id: z.string() });

function comesFromThisSite(request: NextRequest): boolean {
  return request.headers.get("origin") === new URL(env.NEXT_PUBLIC_SITE_URL).origin;
}

async function requestedUser(request: NextRequest): Promise<TestUser | undefined> {
  const body: unknown = await request.json().catch(() => {
    void logVisitorError(request.headers, SOURCE, "The body is not JSON", {}, { alert: false });
    return null;
  });
  const { data } = requestSchema.safeParse(body);
  return TEST_USERS.find(({ id }) => id === data?.id);
}

async function createOneTimeToken({ email }: TestUser): Promise<string> {
  const { data, error } = await createServiceClient().auth.admin.generateLink({
    type: "recovery",
    email,
  });
  if (error) throw error;
  return data.properties.hashed_token;
}

export async function POST(request: NextRequest): Promise<Response> {
  if (!toolbarPlace() || !comesFromThisSite(request)) return new Response(null, { status: 404 });
  const user = await requestedUser(request);
  if (!user) return new Response(null, { status: 404 });

  try {
    const token_hash = await createOneTimeToken(user);
    return Response.json({ data: { token_hash }, error: null }, NO_STORE);
  } catch (error) {
    const failure = failAction(SOURCE, error, { user_not_found: "not_found" });
    return Response.json(failure, { ...NO_STORE, status: 500 });
  }
}
