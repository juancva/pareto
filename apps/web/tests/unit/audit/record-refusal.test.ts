// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockLogAudit } = vi.hoisted(() => ({ mockLogAudit: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logAudit: mockLogAudit, logError: vi.fn() }));

import { recordRefusal, type RefusalReason } from "@/lib/audit/record-refusal";

const rows = () => mockLogAudit.mock.calls.map(([row]) => row.afterData);
const reasons = () => rows().map(({ reason }) => reason);

async function refuse(actorId: string, reason: RefusalReason, times: number) {
  for (let i = 0; i < times; i += 1) {
    await recordRefusal({ actorId, attemptedAction: "admin-users.change-email", reason });
  }
}

describe("recordRefusal under a flood", () => {
  beforeEach(() => vi.clearAllMocks());

  it("keeps ten rows and one more that says others were left out", async () => {
    await refuse("flooding-actor", "forbidden", 50);
    expect(reasons()).toEqual(Array(11).fill("forbidden"));
    expect(rows().filter((row) => row.further_refusals_suppressed)).toEqual([rows()[10]]);
  });

  it("still records a refusal on an admin after decoy targets used up their own limit", async () => {
    await refuse("decoy-actor", "target_not_found", 50);
    mockLogAudit.mockClear();
    await refuse("decoy-actor", "cannot_modify_admin", 1);
    expect(reasons()).toEqual(["cannot_modify_admin"]);
  });
});
