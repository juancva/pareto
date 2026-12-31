import { expect, it } from "vitest";
import { TEST_USERS } from "@/lib/dev-toolbar/test-users";

it("gives each test user an id of its own, because the sign-in route takes the first match", () => {
  expect(new Set(TEST_USERS.map(({ id }) => id)).size).toBe(TEST_USERS.length);
});
