import { expect, it } from "vitest";
import { toSlug } from "../index";

it("turns a title into the words of an address", () => {
  expect(toSlug("  Café & Té: Menú 2 ")).toBe("cafe-te-menu-2");
});
