import { expect, it } from "vitest";
import { cn } from "../src/index";

it("merges conditional overrides with defaults and keeps unrelated classes", () => {
  expect(cn("px-4 py-2", [{ "px-6": true, "py-4": false }])).toBe("py-2 px-6");
});
