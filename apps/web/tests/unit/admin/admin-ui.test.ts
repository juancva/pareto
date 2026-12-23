import { describe, expect, it } from "vitest";
import { getActionVariant } from "@/lib/admin/utils";

describe("getActionVariant", () => {
  it.each([
    ["signup", "success"],
    ["user.signup", "success"],
    ["profile.created", "success"],
    ["user.reactivated", "success"],
    ["user.deactivated", "destructive"],
    ["user.deleted", "destructive"],
    ["user.role_changed", "warning"],
    ["user.profile_updated", "secondary"],
    ["setting.updated", "secondary"],
    ["login", "secondary"],
  ])("maps %s to %s", (action, variant) => {
    expect(getActionVariant(action)).toBe(variant);
  });
});
