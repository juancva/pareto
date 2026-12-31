// @vitest-environment node

import { expect, it } from "vitest";
import {
  PENDING_INVITATION_CODE,
  TEST_ORGANIZATIONS,
  TEST_USERS,
} from "@/lib/dev-toolbar/test-users";
import { readCheckout } from "../../utils/checkout-addresses";

const seed = readCheckout("supabase/seed.sql");
const valuesOf = (table: string) =>
  [...seed.matchAll(new RegExp(`INSERT INTO ${table} \\([^)]*\\)\\s*VALUES([^;]*);`, "g"))]
    .map(([, values]) => values)
    .join();
const profiles = valuesOf("profiles");
const accounts = valuesOf("auth\\.users");
const logins = /INSERT INTO identity_private\.logins[^;]*;/.exec(seed)?.[0] ?? "";

it.each(TEST_USERS)(
  "$email is a person of the seed who can log in",
  ({ email, firstName, lastName }) => {
    expect(profiles, "Add a row to profiles in supabase/seed.sql").toContain(
      `'${email}', '${firstName}', '${lastName}'`,
    );
    expect(accounts, "Add a row to auth.users in supabase/seed.sql").toContain(`'${email}'`);
    expect(logins, "Add the email to identity_private.logins in supabase/seed.sql").toContain(
      `'${email}'`,
    );
  },
);

const idOf = (rows: string, text: string) =>
  new RegExp(`'([0-9a-f-]{36})',\\s*'${text}'`).exec(rows)?.[1] ?? `no id for ${text}`;
const seededOrganizations = valuesOf("organizations");
const organizationId = (name: keyof typeof TEST_ORGANIZATIONS) =>
  idOf(seededOrganizations, TEST_ORGANIZATIONS[name].publicId);

it.each(Object.values(TEST_ORGANIZATIONS))(
  "$name is an organization of the seed",
  (organization) => {
    expect(seededOrganizations).toContain(`'${organization.publicId}', '${organization.name}'`);
  },
);

it.each(TEST_USERS)("$email has the case that the seed gives it", (user) => {
  const id = idOf(profiles, user.email);
  const memberships = [
    ...valuesOf("organization_members").matchAll(/\('([^']+)', '([^']+)', '([^']+)'\)/g),
  ].filter(([, , person]) => person === id);
  expect(memberships.map(([, organization, , orgRole]) => [organization, orgRole])).toEqual(
    user.memberships.map(({ organization, orgRole }) => [organizationId(organization), orgRole]),
  );

  const [, appRole, state] =
    new RegExp(`'${user.email}', '[^']+', '[^']+', '(\\w+)'(,\\s*false, now\\(\\))?`).exec(
      profiles,
    ) ?? [];
  expect(appRole).toBe(user.role === "Admin" ? "admin" : "standard");
  expect(state !== undefined).toBe(user.isDeactivated ?? false);
});

it("invites a test user to the organization and role of the seed", () => {
  const invited = TEST_USERS.flatMap(({ email, invitation }) =>
    invitation ? [{ email, ...invitation }] : [],
  );
  expect(invited).toHaveLength(1);
  for (const { email, organization, orgRole } of invited) {
    expect(valuesOf("organization_invitations")).toMatch(
      new RegExp(`'${organizationId(organization)}',\\s*'${email}', '${orgRole}'`),
    );
  }
});

it("opens the invitation that the seed sends", () => {
  expect(valuesOf("organization_invitations")).toMatch(
    new RegExp(`'invited@example\\.test'[^;]*'${PENDING_INVITATION_CODE}'`),
  );
});

it("names each test user once", () => {
  expect(new Set(TEST_USERS.map(({ id }) => id)).size).toBe(TEST_USERS.length);
  expect(new Set(TEST_USERS.map(({ email }) => email)).size).toBe(TEST_USERS.length);
});
