// @vitest-environment node

import { expect, it } from "vitest";
import { scaleToFit } from "@/lib/dev-toolbar/devices";

it("fits the widest page in the window of a phone", () => {
  const scale = scaleToFit({ width: 3840, height: 1080 }, { width: 272, height: 480 });
  expect(3840 * scale).toBeCloseTo(272);
});
