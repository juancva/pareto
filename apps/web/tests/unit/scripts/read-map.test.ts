// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { ReadExceptions } from "../../../../../packages/hooks/src/reads/exceptions";
import {
  buildReadMap,
  renderReadMap,
  type ClientFunction,
  type ClientFunctionScan,
} from "../../../../../scripts/read-map.mts";

const APPROVAL = { reason: "test", approvedBy: "Someone", approvedOn: "2026-12-27" } as const;
const NO_EXCEPTIONS: ReadExceptions = { gates: [], inputs: [] };
const ONE_GATE: ReadExceptions = {
  gates: [{ function: "is_admin", ...APPROVAL }],
  inputs: [],
};

const read = (name: string, changes: Partial<ClientFunction> = {}): ClientFunction => ({
  name,
  writes: false,
  readsTables: true,
  tables: ["public.orders"],
  decidesAccess: false,
  problems: [],
  ...changes,
});
const gate = read("is_admin", { decidesAccess: true, tables: ["public.profiles"] });
const scanOf = (...functions: ClientFunction[]) => ({ sessionTables: [], functions });

describe("the read map", () => {
  it("sorts functions into reads, gates, writes and those that touch no table", () => {
    const map = buildReadMap(
      scanOf(
        read("get_orders"),
        gate,
        read("pay_order", { writes: true }),
        read("format_price", { readsTables: false, tables: [] }),
      ),
      ONE_GATE,
    );
    expect(map).toEqual({
      reads: { get_orders: { tables: ["orders"], refetchMs: 300_000 } },
      gates: ["is_admin"],
      writes: ["pay_order"],
      withoutTables: ["format_price"],
    });
  });

  it("keeps the names of private tables out of the file, and uses their interval", () => {
    const orders = read("get_orders", { tables: ["auth.users", "public.orders"] });
    const map = buildReadMap(scanOf(orders), {
      gates: [],
      inputs: [{ read: "get_orders", table: "auth.users", refetchMs: 60_000, ...APPROVAL }],
    });
    expect(map.reads.get_orders).toEqual({ tables: ["orders"], refetchMs: 60_000 });
    expect(renderReadMap(map)).not.toContain("users");
  });

  it("writes the names of gates and writes as values, because lint reads them", () => {
    const map = buildReadMap(
      scanOf(read("get_orders"), gate, read("pay_order", { writes: true })),
      ONE_GATE,
    );
    expect(renderReadMap(map)).toContain('GATES = ["is_admin"] as const');
    expect(renderReadMap(map)).toContain('WRITES = ["pay_order"] as const');
  });

  it("uses the shortest interval when a read has several inputs without a notice", () => {
    const orders = read("get_orders", { tables: ["auth.users", "public.orders", "public.visits"] });
    const map = buildReadMap(scanOf(orders), {
      gates: [],
      inputs: [
        { read: "get_orders", table: "auth.users", refetchMs: 120_000, ...APPROVAL },
        { read: "get_orders", table: "public.visits", refetchMs: 60_000, ...APPROVAL },
      ],
    });
    expect(map.reads.get_orders).toEqual({ tables: ["orders"], refetchMs: 60_000 });
  });

  it.each<[string, ClientFunctionScan, ReadExceptions, string]>([
    ["no function at all", scanOf(), NO_EXCEPTIONS, "found no read"],
    ["only writes", scanOf(read("pay", { writes: true })), NO_EXCEPTIONS, "found no read"],
    [
      "a function it cannot scan",
      scanOf(read("get_orders", { problems: ["public.helper() has dynamic SQL"] })),
      NO_EXCEPTIONS,
      "get_orders: public.helper() has dynamic SQL",
    ],
    [
      "two functions with one name",
      scanOf(read("get_orders"), read("get_orders")),
      NO_EXCEPTIONS,
      "get_orders: two functions share this name",
    ],
    ["a gate without an entry", scanOf(read("get_orders"), gate), NO_EXCEPTIONS, "is_admin: "],
    [
      "a gate entry for a function that does not exist",
      scanOf(read("get_orders")),
      ONE_GATE,
      "is_admin: its gate entry matches no read",
    ],
    [
      "a gate entry for a write",
      scanOf(read("get_orders"), read("is_admin", { writes: true })),
      ONE_GATE,
      "is_admin: its gate entry matches no read",
    ],
    [
      "an input entry for a table the read does not use",
      scanOf(read("get_orders")),
      {
        gates: [],
        inputs: [{ read: "get_orders", table: "auth.users", refetchMs: 60_000, ...APPROVAL }],
      },
      "get_orders: its input entry for auth.users matches nothing",
    ],
    [
      "a private table without an input entry",
      scanOf(read("get_orders", { tables: ["auth.users", "public.orders"] })),
      NO_EXCEPTIONS,
      "get_orders: reads auth.users, which never sends a notice. It needs an approved input entry",
    ],
    [
      "a read that no notice could refresh",
      scanOf(read("get_orders", { tables: [] })),
      NO_EXCEPTIONS,
      "get_orders: ",
    ],
  ])("refuses %s and names it", (_case, scan, exceptions, message) => {
    expect(() => buildReadMap(scan, exceptions)).toThrow(message);
  });

  it("reports every problem at once", () => {
    const broken = scanOf(read("a", { problems: ["x"] }), read("b", { problems: ["y"] }));
    expect(() => buildReadMap(broken, NO_EXCEPTIONS)).toThrow(/a: x\n.*b: y/);
  });
});
