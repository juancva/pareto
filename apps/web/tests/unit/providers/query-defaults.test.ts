// @vitest-environment node

import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { defaultQueryOptions } from "@/lib/query-defaults";

afterEach(() => void vi.useRealTimers());

it("leaves no timer on the server that keeps the data of a finished request", async () => {
  vi.useFakeTimers();
  const queryClient = new QueryClient({ defaultOptions: defaultQueryOptions });
  await queryClient.prefetchQuery({ queryKey: ["any"], queryFn: () => "data" });
  expect(queryClient.getQueryData(["any"])).toBe("data");
  expect(vi.getTimerCount()).toBe(0);
});
