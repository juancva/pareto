import type { ReactElement } from "react";
import { expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

import { columns } from "@/app/(app)/admin/users/columns";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { AdminUser } from "@/lib/hooks/use-admin-users";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const MINUTE = 60_000;
const before = (ms: number) => new Date(Date.now() - ms).toISOString();

function openCell(columnId: string, user: Partial<AdminUser>) {
  const cell = columns.find(({ id }) => id === columnId)?.cell;
  if (typeof cell !== "function") throw new Error(`the ${columnId} column has no cell`);
  const content = cell({ row: { original: user } } as Parameters<typeof cell>[0]);
  render(<TooltipProvider>{content as ReactElement}</TooltipProvider>);
}

it.each([
  ["last_active", "lastActiveAt"],
  ["last_login", "lastSignInAt"],
  ["joined", "createdAt"],
])("gives the exact date of %s to the keyboard and to a screen reader", async (column, field) => {
  openCell(column, { [field]: before(10 * MINUTE) });
  const date = screen.getByRole("button", { name: "10 minutes ago" });
  act(() => date.focus());
  expect(date).toHaveAccessibleDescription(/\w{3} \d{1,2}, \d{4}, \d{1,2}:\d{2}/);
});

it("says in words that a person is active now", () => {
  openCell("last_active", { lastActiveAt: before(MINUTE) });
  expect(screen.getByText("Active now")).toBeVisible();
});

it("does not call a recent login active", () => {
  openCell("last_login", { lastSignInAt: before(MINUTE) });
  expect(screen.queryByText("Active now")).toBeNull();
});
