// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import {
  DASHBOARD_INVITATION,
  EMAIL_CATALOG,
} from "../../../../../supabase/functions/_shared/emails/catalog";

const ROOT = resolve(__dirname, "../../../../..");
const SCREENS_THAT_SEND_A_LINK = [
  "apps/web/components/auth/magic-link-form.tsx",
  "apps/web/components/admin/recovery-link-view.tsx",
];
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

const lifeInSupabaseAuth = () =>
  Number(/^\[auth\.email\][^[]*^otp_expiry = (\d+)/m.exec(read("supabase/config.toml"))?.[1]);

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

const lifeOfAnInvitationFrom = (issuer: string) => () =>
  intervalInForce(issuer, /now\(\) \+ interval '([^']+)'/);
const lifeOfAnOrganizationInvitation = lifeOfAnInvitationFrom("invite_to_organization");
const lifeOfAnAppInvitation = lifeOfAnInvitationFrom("invite_to_app");

const LIFE_IN_INVITE_DIALOG: Record<string, () => number> = {
  "apps/web/components/organizations/invite-dialog.tsx": lifeOfAnOrganizationInvitation,
  "apps/web/components/admin/invite-user-dialog.tsx": lifeOfAnAppInvitation,
};

const LIFE_AT_ITS_SOURCE: Record<string, () => number> = {
  confirm_email: () =>
    intervalInForce("redeem_sign_up_code", /c_lifetime\s+constant interval := interval '([^']+)'/),
  organization_invitation: lifeOfAnOrganizationInvitation,
  reset_password: lifeInSupabaseAuth,
  sign_in_link: lifeInSupabaseAuth,
  confirm_new_email: lifeInSupabaseAuth,
  verification_code: lifeInSupabaseAuth,
  app_invitation: lifeOfAnAppInvitation,
};

const emailsWithLinkOrCode = Object.entries(EMAIL_CATALOG).flatMap(([key, email]) =>
  email.action === "link" || email.action === "code" ? [{ key, expires_in: email.expires_in }] : [],
);

it.each(emailsWithLinkOrCode)(
  "$key says how long its link or code lasts",
  ({ key, expires_in }) => {
    expect(inSeconds(expires_in)).toBe(LIFE_AT_ITS_SOURCE[key]?.());
  },
);

it("the invitation from the Supabase dashboard says how long its link lasts", () => {
  expect(inSeconds(DASHBOARD_INVITATION.expires_in)).toBe(lifeInSupabaseAuth());
});

it("says how long the first pause of a password lasts", () => {
  const { subject, body } = EMAIL_CATALOG.password_paused.original;
  const times = `${subject} ${JSON.stringify(body)}`.match(/\d+ (?:minute|hour|day)s?/g) ?? [];
  expect(times).toHaveLength(3);
  const pause = intervalInForce(
    "password_verification_attempt_hook",
    /c_first_pause\s+constant interval := interval '([^']+)'/,
  );
  expect(new Set(times.map(inSeconds))).toEqual(new Set([pause]));
});

it("says on every screen how long a link of Supabase Auth lasts", () => {
  const screens = ["auth", "admin"].flatMap((folder) =>
    readdirSync(join(ROOT, "apps/web/components", folder))
      .filter((name) => name.endsWith(".tsx"))
      .map((name) => `apps/web/components/${folder}/${name}`)
      .filter((path) => !(path in LIFE_IN_INVITE_DIALOG))
      .flatMap(promisesOf),
  );
  expect(screens).toEqual(
    SCREENS_THAT_SEND_A_LINK.map((path) => ({ path, seconds: lifeInSupabaseAuth() })),
  );
});

it.each(Object.entries(LIFE_IN_INVITE_DIALOG))(
  "%s says how long an invitation lasts",
  (path, life) => {
    expect(promisesOf(path)).toEqual([{ path, seconds: life() }]);
  },
);
