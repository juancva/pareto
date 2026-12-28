import { expect, expectTypeOf, it } from "vitest";
import type { ParetoClient } from "@repo/db/types";

import * as entry from "../src/index";
import * as connection from "../src/subscribe-to-broadcast";
import * as timing from "../src/live/recovery-timing";
import * as exceptions from "../src/reads/exceptions";
import * as factory from "../src/reads/live-query";
import * as map from "../src/reads/read-map.generated";

const client = { rpc: () => Promise.resolve({ data: "reply", error: null }) } as never;
const common = { queryKey: ["key"], staleTime: 0 };

it("takes the name of a read and refuses a gate and a write, by type", () => {
  const build = (typed: ParetoClient) => [
    factory.liveQueryOptions(typed, {
      ...common,
      read: "get_app_settings",
      toData: (reply) => expectTypeOf(reply).not.toBeAny(),
    }),
    factory.liveQueryOptions(typed, {
      ...common,
      // @ts-expect-error a gate is not a read
      read: "is_admin",
      toData: () => null,
    }),
    factory.liveQueryOptions(typed, {
      ...common,
      // @ts-expect-error a write is not a read
      read: "update_my_profile",
      toData: () => null,
    }),
  ];
  expectTypeOf(build).toBeFunction();
});

it("passes on whether the query is enabled", () => {
  expect(entry.myOrganizationsQueryOptions(client, { enabled: false }).enabled).toBe(false);
  expect(entry.myInvitationQueryOptions(client, "c0de", { enabled: false }).enabled).toBe(false);
});

it("keeps the map, the exceptions, the factory and the connection out of the entry point", () => {
  const internal = [connection, timing, exceptions, factory, map].flatMap(Object.keys);
  expect(internal).toEqual(expect.arrayContaining(["READS", "RECOVERY", "subscribeToBroadcast"]));
  expect(Object.keys(entry).filter((name) => internal.includes(name))).toEqual([]);
});
