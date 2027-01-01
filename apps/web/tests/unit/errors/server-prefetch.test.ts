import { beforeEach, expect, it, vi } from "vitest";
import type { DbClient } from "@repo/db/types";

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logError }));

import { appSettingsQueryOptions } from "@repo/hooks";
import { getQueryClient } from "@/lib/get-query-client";

beforeEach(() => vi.clearAllMocks());

const clientThatAnswers = (reply: object) =>
  ({ rpc: vi.fn().mockResolvedValue(reply) }) as unknown as DbClient;

it.each([
  ["only logs a refusal", "42501", "forbidden", false],
  ["alerts of a failure", "XX000", "unexpected", true],
  ["alerts of a lost connection", "", "unavailable", true],
])("%s of a prefetch, which the page itself never sees", async (_what, code, shown, alert) => {
  const error = { code, message: "raw detail" };
  const queryClient = getQueryClient();
  await queryClient.prefetchQuery({
    ...appSettingsQueryOptions(clientThatAnswers({ data: null, error })),
    retry: false,
  });
  expect(logError).toHaveBeenCalledExactlyOnceWith(
    "server.prefetch",
    "raw detail",
    {
      read: "get_app_settings",
      code: shown,
      providerCode: code || undefined,
    },
    { alert },
  );
});
