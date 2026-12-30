// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { EMAIL_CATALOG } from "../../../../../supabase/functions/_shared/emails/catalog";

const ROOT = resolve(__dirname, "../../../../..");
const INVITE_DIALOG = "apps/web/components/organizations/invite-dialog.tsx";
const MIGRATIONS = "supabase/migrations";
const SECONDS = { minute: 60, hour: 3600, day: 86400 };

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

const inSeconds = (time: string) => {
  const [, amount, unit] = /^(\d+) (minute|hour|day)s?$/.exec(time) ?? [];
  if (!unit) throw new Error(`"${time}" is not a time`);
  return Number(amount) * SECONDS[unit as keyof typeof SECONDS];
};

const promisesOf = (path: string) =>
  [...read(path).matchAll(/expires in\s+(\d+)\s+((?:minute|hour|day)s?)/g)].map(
    ([, amount, unit]) => ({ path, seconds: inSeconds(`${amount} ${unit}`) }),
  );

it("says how long a link or code of Supabase Auth lasts exactly as it is configured", () => {
  const configured = Number(
    /^\[auth\.email\][^[]*^otp_expiry = (\d+)/m.exec(read("supabase/config.toml"))?.[1],
  );
  expect(configured).toBeGreaterThan(0);
  const { reset_password, sign_in_link, confirm_new_email, verification_code, app_invitation } =
    EMAIL_CATALOG;
  const emails = [
    reset_password,
    sign_in_link,
    confirm_new_email,
    verification_code,
    app_invitation,
  ];
  expect(emails.filter(({ expires_in }) => inSeconds(expires_in) !== configured)).toEqual([]);

  const screens = ["auth", "admin"].flatMap((folder) =>
    readdirSync(join(ROOT, "apps/web/components", folder))
      .filter((name) => name.endsWith(".tsx"))
      .flatMap((name) => promisesOf(`apps/web/components/${folder}/${name}`)),
  );
  expect(screens.length).toBeGreaterThan(0);
  expect(screens.filter(({ seconds }) => seconds !== configured)).toEqual([]);
});

function intervalInForce(name: string, lifetime: RegExp): number {
  const definition = new RegExp(
    `CREATE (?:OR REPLACE )?FUNCTION public\\.${name}\\([\\s\\S]*?\\n\\$\\$;`,
    "g",
  );
  const inForce = readdirSync(join(ROOT, MIGRATIONS))
    .sort()
    .flatMap((file) => read(`${MIGRATIONS}/${file}`).match(definition) ?? [])
    .at(-1);
  return inSeconds(lifetime.exec(inForce ?? "")?.[1] ?? "");
}

it("says how long a sign-up code lasts exactly as the database does", () => {
  const lifetime = /c_lifetime\s+constant interval := interval '([^']+)'/;
  expect(inSeconds(EMAIL_CATALOG.confirm_email.expires_in)).toBe(
    intervalInForce("redeem_sign_up_code", lifetime),
  );
});

it("says how long an organization invitation lasts exactly as the database does", () => {
  const seconds = intervalInForce("invite_to_organization", /now\(\) \+ interval '([^']+)'/);
  expect(inSeconds(EMAIL_CATALOG.organization_invitation.expires_in)).toBe(seconds);
  expect(promisesOf(INVITE_DIALOG)).toEqual([{ path: INVITE_DIALOG, seconds }]);
});
