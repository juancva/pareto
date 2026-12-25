import type { Instrumentation } from "next";

type ErrorFields = { [key in "message" | "name" | "stack" | "digest"]?: unknown };

function placeOfCrash({ message, stack }: ErrorFields): string {
  const stackWithoutMessage = String(stack).replace(String(message), "");
  const firstFrame = /^\s+at (.+)$/m.exec(stackWithoutMessage)?.[1] ?? "";
  return firstFrame.replace(/:\d+:\d+(?=\)?$)/, "");
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { wasLoggedByFailPage } = await import("@/lib/errors/fail-page");
  if (wasLoggedByFailPage(error)) return;

  const { logVisitorError } = await import("@/lib/logging/log-visitor-error");
  const { message, name, stack, digest }: ErrorFields = Object(error);
  const source = `next/${context.routeType}`;
  await logVisitorError(
    new Headers({ "x-forwarded-for": String(request.headers["x-forwarded-for"]) }),
    source,
    typeof message === "string" ? message : String(error),
    {
      reference: digest,
      route: context.routePath,
      method: request.method,
    },
    {
      alert: true,
      fingerprint: `${source} ${context.routePath} ${name} ${placeOfCrash({ message, stack })}`,
    },
  );
};
