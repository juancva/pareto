import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const PROBE = join(__dirname, "../../../../../scripts/verify-post-squash-hardening.sql");

it("tells how to restore each grant without naming a migration, because a squash deletes them all", () => {
  const probe = readFileSync(PROBE, "utf8");
  expect(probe.match(/\b\d{14}_\w+|\w+ migration\b/g)).toBeNull();
});
