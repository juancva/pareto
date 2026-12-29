import { beforeEach, expect, it, vi } from "vitest";
import type { DbClient } from "@repo/db/types";

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logError }));

import { appSettingsQueryOptions } from "@repo/hooks";
import { getQueryClient } from "@/lib/get-query-client";

beforeEach(() => vi.clearAllMocks());

const clientThatAnswers = (reply: object) =>
  ({ rpc: vi.fn().mockResolvedValue(reply) }) as unknown as DbClient;

it("logs a failed prefetch, which the page itself never sees", async () => {
  const error = { code: "42501", message: "permission denied" };
  const queryClient = getQueryClient();
  await queryClient.prefetchQuery({
    ...appSettingsQueryOptions(clientThatAnswers({ data: null, error })),
    retry: false,
  });
  expect(logError).toHaveBeenCalledExactlyOnceWith("server.prefetch", "permission denied", {
    read: "get_app_settings",
    code: "forbidden",
    providerCode: "42501",
  });
});

it("logs nothing when the prefetch works", async () => {
  await getQueryClient().prefetchQuery(
    appSettingsQueryOptions(clientThatAnswers({ data: [], error: null })),
  );
  expect(logError).not.toHaveBeenCalled();
});
