import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { AUTHORIZATION_CALLERS } from "../src/reads/authorization-callers";

const ROOT = resolve(__dirname, "../../..");

it("names each file once", () => {
  const files = AUTHORIZATION_CALLERS.map(({ file }) => file);
  expect(new Set(files).size).toBe(files.length);
});

it.each(AUTHORIZATION_CALLERS)(
  "$file still calls every function and table of its entry",
  ({ file, functions, tables }) => {
    const source = readFileSync(resolve(ROOT, file), "utf8");
    const unused = [...functions, ...tables].filter((name) => !source.includes(`"${name}"`));
    expect(unused).toEqual([]);
  },
);
