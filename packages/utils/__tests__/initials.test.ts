import { expect, it } from "vitest";
import { getInitials, personName } from "../src/index";

it.each([
  ["Juan", "Doe", undefined, "JD"],
  ["ana", "bolivar", "x@example.test", "AB"],
  ["A", "Diaz", undefined, "AD"],
  ["Carlos", undefined, undefined, "CA"],
  ["Z", undefined, undefined, "Z"],
  [undefined, "Smith", undefined, "SM"],
  [undefined, "X", undefined, "X"],
  ["   ", "Rivera", undefined, "RI"],
  ["   ", "   ", "test@example.test", "T"],
  [undefined, undefined, undefined, "U"],
  ["", "   ", "", "U"],
])("shows %j %j %j as %s", (firstName, lastName, email, initials) => {
  expect(getInitials(firstName, lastName, email)).toBe(initials);
});

it.each([
  ["Ana", "Bolivar", "Ana Bolivar"],
  ["Ana", null, "Ana"],
  [null, "Bolivar", "Bolivar"],
  [" ", "", "ana@example.test"],
  [null, null, "ana@example.test"],
])("names the person %j %j as %s", (firstName, lastName, name) => {
  expect(personName({ firstName, lastName, email: "ana@example.test" })).toBe(name);
});
