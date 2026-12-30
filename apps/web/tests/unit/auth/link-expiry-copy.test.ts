// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { EMAIL_CATALOG } from "../../../../../supabase/functions/_shared/emails/catalog";

const ROOT = resolve(__dirname, "../../../../..");
const TEMPLATES = "supabase/functions/send-email-hook/templates";
const SIGN_UP_CODE = `${TEMPLATES}/confirmation.tsx`;
const INVITATION = [
  "supabase/functions/send-organization-invitation/invitation.tsx",
  "apps/web/components/organizations/invite-dialog.tsx",
];
const MIGRATIONS = "supabase/migrations";
const SECONDS = { minute: 60, hour: 3600, day: 86400 };

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

const filesThatMayPromiseATime = [
  ...INVITATION,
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
      path,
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
  const links = promises.filter(({ path }) => ![SIGN_UP_CODE, ...INVITATION].includes(path));
  expect(links.filter(({ seconds }) => seconds !== configured)).toEqual([]);
  expect(EMAIL_CATALOG.reset_password.minutes_until_expiry * SECONDS.minute).toBe(configured);
});

function lastInMigrations(lifetime: RegExp): number {
  const found = readdirSync(join(ROOT, MIGRATIONS))
    .sort()
    .flatMap((name) => [...read(`${MIGRATIONS}/${name}`).matchAll(lifetime)]);
  return Number(found.at(-1)?.[1]);
}

it("says how long a sign-up code lasts exactly as the database does", () => {
  const minutes = lastInMigrations(
    /redeem_sign_up_code[\s\S]*?c_lifetime\s+constant interval := interval '(\d+) minutes'/g,
  );
  expect(minutes).toBeGreaterThan(0);
  const code = promises.filter(({ path }) => path === SIGN_UP_CODE);
  expect(code.map(({ seconds }) => seconds)).toEqual([minutes * SECONDS.minute]);
});

it("says how long an organization invitation lasts exactly as the database does", () => {
  const days = lastInMigrations(
    /CREATE (?:OR REPLACE )?FUNCTION public\.invite_to_organization\([\s\S]*?now\(\) \+ interval '(\d+) days'/g,
  );
  expect(days).toBeGreaterThan(0);
  const invitation = promises.filter(({ path }) => INVITATION.includes(path));
  expect(invitation.map(({ path, seconds }) => [path, seconds])).toEqual(
    INVITATION.map((path) => [path, days * SECONDS.day]),
  );
});
