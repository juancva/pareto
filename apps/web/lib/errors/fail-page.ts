import { AppError } from "@repo/db/errors";
import { failAction } from "@/lib/errors/fail-action";

export type PageFailure = AppError & { digest: string };

export function failPage(source: string, cause: unknown): PageFailure {
  const { code, reference } = failAction(source, cause).error;
  const failure = new AppError(code, { cause, reference });
  return Object.assign(failure, { digest: reference ?? code });
}

export function wasLoggedByFailPage(error: unknown): boolean {
  const { digest, reference, code }: { [key in keyof PageFailure]?: unknown } = Object(error);
  return digest !== undefined && digest === (reference ?? code);
}
