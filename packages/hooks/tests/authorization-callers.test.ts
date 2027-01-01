import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { AUTHORIZATION_CALLERS } from "../authorization-callers";

const ROOT = resolve(__dirname, "../../..");

it.each(AUTHORIZATION_CALLERS)(
  "$file still calls every function of its entry",
  ({ file, functions }) => {
    const source = readFileSync(resolve(ROOT, file), "utf8");
    const unused = functions.filter((name) => !source.includes(`"${name}"`));
    expect(unused).toEqual([]);
  },
);
