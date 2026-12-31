import { createElement, type ReactNode } from "react";
import {
  dehydrate,
  hydrate,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import * as entry from "../src/index";

const client = { rpc: () => Promise.resolve({ data: "reply", error: null }) } as never;

it("passes on whether the query is enabled", () => {
  expect(entry.myOrganizationsQueryOptions(client, { enabled: false }).enabled).toBe(false);
  expect(entry.myInvitationQueryOptions(client, "c0de", { enabled: false }).enabled).toBe(false);
});

it("does not read again in the browser what the server read a moment before", async () => {
  const rpc = vi.fn(async () => ({ data: [], error: null }));
  const server = new QueryClient();
  await server.prefetchQuery(entry.myOrganizationsQueryOptions({ rpc } as never));
  const browser = new QueryClient();
  hydrate(browser, dehydrate(server));
  const { result } = renderHook(
    () => useQuery(entry.myOrganizationsQueryOptions({ rpc } as never)),
    {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client: browser }, children),
    },
  );
  expect(result.current.data).toEqual([]);
  expect(rpc).toHaveBeenCalledOnce();
});

it("keeps the map, the exceptions, the factory and the connection out of the main entry", () => {
  const internal = [
    "READS",
    "READ_EXCEPTIONS",
    "RECOVERY",
    "isLive",
    "liveQueryOptions",
    "subscribeToBroadcast",
    "usesAnyOf",
  ];
  expect(Object.keys(entry).filter((name) => internal.includes(name))).toEqual([]);
});
