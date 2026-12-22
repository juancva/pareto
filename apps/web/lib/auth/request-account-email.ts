import { toAppError, type AppErrorCode } from "@repo/db/errors";
import { reportHiddenFailure } from "@/lib/errors/report-failure";

const SAME_FOR_EVERY_EMAIL: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "rate_limited",
  "network",
]);

export async function requestAccountEmail(
  source: string,
  send: () => Promise<{ error: unknown }>,
): Promise<{ accepted: boolean }> {
  const error = await send().then(
    (result) => result.error,
    (thrown: unknown) => thrown ?? new Error("The request was rejected"),
  );
  if (!error) return { accepted: true };

  const failure = toAppError(error);
  if (SAME_FOR_EVERY_EMAIL.has(failure.code)) throw failure;

  reportHiddenFailure(source, failure);
  return { accepted: false };
}
