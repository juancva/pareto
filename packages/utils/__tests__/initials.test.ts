import { expect, it } from "vitest";
import { getInitials } from "../src/index";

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
