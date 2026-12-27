import type { NextRequest } from "next/server";
import { logVisitorError } from "@/lib/logging/log-visitor-error";
import { getClientIp } from "@/lib/security/client-ip";

const LONGEST_VALUE = 200;

function alertOfProbing(request: NextRequest): Response {
  void logVisitorError(
    request.headers,
    "security.decoy",
    "Someone is probing the app: a path that nothing links to was opened",
    {
      method: request.method,
      path: request.nextUrl.pathname.slice(0, LONGEST_VALUE),
      ip: getClientIp(request.headers),
      user_agent: request.headers.get("user-agent")?.slice(0, LONGEST_VALUE),
    },
    { alert: true },
  );
  return new Response(null, { status: 404 });
}

export {
  alertOfProbing as GET,
  alertOfProbing as POST,
  alertOfProbing as PUT,
  alertOfProbing as PATCH,
  alertOfProbing as DELETE,
  alertOfProbing as OPTIONS,
};
