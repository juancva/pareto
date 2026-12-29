import { expect, it } from "vitest";
import { changedNames } from "../src/person-name";

const saved = { firstName: "Ana", lastName: null };

it.each(["Ana ", "Ana\u00a0", "\tAna"])("finds no change in %j", (firstName) => {
  expect(changedNames(saved, { firstName, lastName: "" })).toEqual({});
});

it("returns the new name without the invisible spaces that SQL would keep", () => {
  expect(changedNames(saved, { firstName: "Ana", lastName: "\u00a0Garcia\t" })).toEqual({
    lastName: "Garcia",
  });
});
