import { describe, expect, it } from "vitest";

import { adminEditUserSchema } from "../index";

const MISSING = "First name is required";

function problemsWith(typed: string, saved: string) {
  const schema = adminEditUserSchema({ firstName: saved, lastName: "Lovelace" });
  const result = schema.safeParse({
    firstName: typed,
    lastName: "Lovelace",
    email: "ada@example.test",
    appRole: "standard",
  });
  return result.error?.issues.map(({ message }) => message) ?? [];
}

describe("adminEditUserSchema", () => {
  it("accepts a missing name only for a person who has none saved", () => {
    expect(problemsWith("", "")).toEqual([]);
    expect(problemsWith("", "Ada")).toEqual([MISSING]);
  });

  it.each(["", "Ada"])("keeps the length rule for a typed name when %j is saved", (saved) => {
    expect(problemsWith("李", saved)).toEqual([]);
    expect(problemsWith("g".repeat(101), saved)).toEqual([
      "First name must be 100 characters or fewer",
    ]);
  });

  it("does not take spaces for a name", () => {
    expect(problemsWith("   ", "Ada")).toEqual([MISSING]);
  });

  it("accepts a saved name that nobody touched, even one that breaks the rule", () => {
    expect(problemsWith("g".repeat(101), "g".repeat(101))).toEqual([]);
  });
});
