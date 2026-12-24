import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { parseConfirmLink, type ConfirmLink } from "@/lib/auth/confirm-link";
import { logVisitorError } from "@/lib/logging/log-visitor-error";

export function requireConfirmLink(
  searchParams: Record<string, string | string[] | undefined>,
): ConfirmLink {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(searchParams)) {
    if (typeof value === "string") params.set(name, value);
  }

  const link = parseConfirmLink(params);
  if (!link) {
    void logVisitorError(headers(), "auth/confirm", "Missing or invalid OTP params", {
      rawType: params.get("type")?.slice(0, 50) ?? null,
      hasTokenHash: params.has("token_hash"),
    });
    redirect("/error?reason=invalid-params");
  }
  return link;
}
