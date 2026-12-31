import { expect, it } from "vitest";
import { getInitials, personName } from "../src/index";

it.each([
  ["ana", "bolivar", "x@example.test", "AB"],
  ["Carlos", null, "", "CA"],
  ["   ", "Rivera", "", "RI"],
  ["   ", "   ", "test@example.test", "T"],
  ["", "   ", "", "U"],
])("shows %j %j %j as %s", (firstName, lastName, email, initials) => {
  expect(getInitials({ firstName, lastName, email })).toBe(initials);
});

it.each([
  ["Ana", "Bolivar", "Ana Bolivar"],
  ["Ana", null, "Ana"],
  [null, "Bolivar", "Bolivar"],
  [" ", "", "ana@example.test"],
])("names the person %j %j as %s", (firstName, lastName, name) => {
  expect(personName({ firstName, lastName, email: "ana@example.test" })).toBe(name);
});
