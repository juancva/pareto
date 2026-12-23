// @vitest-environment node
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { readCheckout, REPO_ROOT } from "../../utils/checkout-addresses";

const FUNCTIONS = "supabase/functions";
const EXAMPLE = `${FUNCTIONS}/.env.example`;

const SET_WITHOUT_THE_FILE = [
  /^SUPABASE_/,
  /_TEST$/,
  /^MAILPIT_HOST$/,
  /^MAILPIT_PORT$/,
  /^LOCAL_API_URL$/,
];

const source = readdirSync(join(REPO_ROOT, FUNCTIONS), { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file) && !/(^|[/.])test\.tsx?$/.test(file))
  .map((file) => readCheckout(`${FUNCTIONS}/${file}`))
  .join("\n");
const names = [...source.matchAll(/\bDeno\s*\.env\s*\.get\(\s*["'`](\w+)["'`]/g)].flatMap(
  ([, name]) => name ?? [],
);

it("finds the variables that the functions read, on one line or several", () => {
  expect(names).toEqual(expect.arrayContaining(["RESEND_API_KEY", "ALLOWED_ORIGINS"]));
});

it("names every one in the example file, or a project deploys without it", () => {
  const example = readCheckout(EXAMPLE);
  const missing = new Set(
    names.filter(
      (name) =>
        !SET_WITHOUT_THE_FILE.some((known) => known.test(name)) &&
        !new RegExp(`\\b${name}=`).test(example),
    ),
  );
  expect([...missing], `Add each one to ${EXAMPLE}, commented if it is optional`).toEqual([]);
});
