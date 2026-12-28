import { expect, expectTypeOf, it } from "vitest";
import type { Database } from "@repo/types/database";
import {
  READS,
  type GateName,
  type NameWithoutTables,
  type ReadName,
  type WriteName,
} from "../src/reads/read-map.generated";

type CallableName = GateName | NameWithoutTables | ReadName | WriteName;
type DatabaseFunction = keyof Database["public"]["Functions"];

const dependenciesOf = <Name extends ReadName>(name: Name) => READS[name];

it("gives the tables and the interval of a read from its name", () => {
  expect(dependenciesOf("get_legal_page")).toEqual({ tables: ["legal_pages"], refetchMs: 300_000 });
  expectTypeOf(dependenciesOf("get_legal_page").tables).toEqualTypeOf<readonly ["legal_pages"]>();
});

it("refuses a gate, a write and a function without tables as a read, by type", () => {
  expectTypeOf<
    Extract<GateName | NameWithoutTables | WriteName, ReadName>
  >().toEqualTypeOf<never>();
  // @ts-expect-error a gate is not a read
  dependenciesOf("is_admin");
  // @ts-expect-error a write is not a read
  dependenciesOf("update_my_profile");
});

it("names only functions and tables of the generated types", () => {
  expectTypeOf<CallableName>().toExtend<DatabaseFunction>();
  expectTypeOf<(typeof READS)[ReadName]["tables"][number]>().toExtend<
    keyof Database["public"]["Tables"]
  >();
});
