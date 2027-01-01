// @vitest-environment node
import { expect, it } from "vitest";

import { lintPlanted } from "./lint-planted";

const suite = (calls: string) =>
  `import { describe, expect, it } from "vitest";\nexport { describe };\nexport const RUN = Boolean(process.env.RUN);\n${calls}\n`;
const body = `() => { expect(1).toBe(1); }`;
const rejected = [`it.skip("a", ${body});`, `describe.skip("a", () => { it("b", ${body}); });`].map(
  (code, index) => ({ call: code, code: suite(code), path: `apps/web/tests/off-${index}.test.ts` }),
);
const accepted = [
  `it("a", ${body});`,
  `it.skipIf(!RUN)("a", ${body});`,
  `describe.skipIf(!RUN)("a", () => { it("b", ${body}); });`,
].map((code, index) => ({
  call: code,
  code: suite(code),
  path: `apps/web/tests/on-${index}.spec.ts`,
}));

const broken = lintPlanted([...rejected, ...accepted]);

it.each(rejected)("rejects $call", ({ path }) => {
  expect(broken.get(path)).toHaveLength(1);
});

it.each(accepted)("accepts $call", ({ path }) => {
  expect(broken.get(path)).toEqual([]);
});
