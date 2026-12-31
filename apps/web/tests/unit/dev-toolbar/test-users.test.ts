// @vitest-environment node

import { expect, it } from "vitest";
import { PENDING_INVITATION_CODE, TEST_USERS } from "@/lib/dev-toolbar/test-users";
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

it("opens the invitation that the seed sends", () => {
  expect(valuesOf("organization_invitations")).toMatch(
    new RegExp(`'invited@example\\.test'[^;]*'${PENDING_INVITATION_CODE}'`),
  );
});

it("names each test user once", () => {
  expect(new Set(TEST_USERS.map(({ id }) => id)).size).toBe(TEST_USERS.length);
  expect(new Set(TEST_USERS.map(({ email }) => email)).size).toBe(TEST_USERS.length);
});
