// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

const ROOT = resolve(__dirname, "../../../../..");
const TEMPLATES = "supabase/functions/send-email-hook/templates";
const SECONDS = { minute: 60, hour: 3600, day: 86400 };

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

const filesThatMayPromiseATime = [
  ...readdirSync(join(ROOT, TEMPLATES)).map((name) => `${TEMPLATES}/${name}`),
  ...["auth", "admin"].flatMap((folder) =>
    readdirSync(join(ROOT, "apps/web/components", folder))
      .filter((name) => name.endsWith(".tsx"))
      .map((name) => `apps/web/components/${folder}/${name}`),
  ),
];

const promises = filesThatMayPromiseATime.flatMap((path) =>
  [...read(path).matchAll(/expires in\s+(\S+)\s+(minute|hour|day)s?/g)].map(
    ([text, amount, unit]) => ({
      where: `${path}: ${text}`,
      seconds: Number(amount) * SECONDS[unit as keyof typeof SECONDS],
    }),
  ),
);

it("says how long a link lasts exactly as Supabase is configured", () => {
  const configured = Number(
    /^\[auth\.email\][^[]*^otp_expiry = (\d+)/m.exec(read("supabase/config.toml"))?.[1],
  );
  expect(configured).toBeGreaterThan(0);
  expect(promises.length).toBeGreaterThanOrEqual(4);
  expect(promises.filter(({ seconds }) => seconds !== configured)).toEqual([]);
});
