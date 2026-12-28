import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { UserRowActions } from "@/components/admin/user-row-actions";
import type { AdminUser } from "@/lib/hooks/use-admin-users";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const user = (fields: Partial<AdminUser>) =>
  ({
    id: "maria",
    email: "maria@example.test",
    appRole: "standard",
    isActive: true,
    ...fields,
  }) as AdminUser;

it.each([
  ["their own row", user({ id: "me", appRole: "admin" }), true],
  ["another admin", user({ appRole: "admin" }), true],
  ["a standard user", user({}), false],
])("offers an admin a password reset according to the row: %s", async (_case, row, isBlocked) => {
  render(<UserRowActions user={row} currentUserId="me" onAction={vi.fn()} />);
  fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
  const item = await screen.findByRole("menuitem", { name: "Reset password" });
  expect(item.hasAttribute("data-disabled")).toBe(isBlocked);
});
