import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { UserRowActions } from "@/components/admin/user-row-actions";
import type { AdminUser } from "@repo/hooks";

const user = (fields: Partial<AdminUser>) =>
  ({
    id: "maria",
    email: "maria@example.test",
    appRole: "standard",
    isActive: true,
    ...fields,
  }) as AdminUser;

it.each([
  [
    "their own row",
    user({ id: "me", appRole: "admin" }),
    "Change your password from your account page",
    "You cannot deactivate yourself",
  ],
  ["another admin", user({ appRole: "admin" }), "Cannot reset another admin's password", ""],
  ["a standard user", user({}), "", ""],
])("offers an admin what they can do to %s", async (_case, row, noReset, noDeactivation) => {
  render(<UserRowActions user={row} currentUserId="me" onAction={vi.fn()} />);
  fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
  for (const [label, reason] of [
    ["Reset password", noReset],
    ["Deactivate", noDeactivation],
  ]) {
    const item = await screen.findByRole("menuitem", { name: new RegExp(`^${label}`) });
    expect(item).toHaveTextContent(new RegExp(`^${label}${reason}$`));
    expect(item.hasAttribute("data-disabled")).toBe(reason !== "");
  }
});
