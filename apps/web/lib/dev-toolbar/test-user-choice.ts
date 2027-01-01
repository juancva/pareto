import type { TestUser } from "./test-users";

export const SIGNED_OUT = "Signed out" as const;

export type TestUserChoice = TestUser | typeof SIGNED_OUT;
