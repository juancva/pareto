import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { wasLoggedByFailPage } = await import("@/lib/errors/fail-page");
  if (wasLoggedByFailPage(error)) return;

  const { logError } = await import("@/lib/logging");
  const { message, digest }: { message?: unknown; digest?: unknown } = Object(error);
  await logError(
    `next/${context.routeType}`,
    typeof message === "string" ? message : String(error),
    {
      reference: digest,
      route: context.routePath,
      method: request.method,
    },
    { alert: true },
  );
};
