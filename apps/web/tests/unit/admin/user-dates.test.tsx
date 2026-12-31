import { UsersIcon } from "lucide-react";
import { afterEach, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

import { columnsFor } from "@/app/(app)/admin/users/columns";
import { DataTable } from "@/components/data-table/data-table";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { AdminUser } from "@repo/hooks";

const MINUTE = 60_000;
const before = (ms: number) => new Date(Date.now() - ms).toISOString();
const ignore = () => undefined;

const NEVER_SEEN: AdminUser = {
  id: "zoe",
  publicId: "user_7YWHMfk9JZe1LMQ5",
  email: "zoe@example.test",
  firstName: "Zoe",
  lastName: "Test",
  avatarUrl: null,
  appRole: "standard",
  isActive: true,
  createdAt: "",
  updatedAt: "",
  lastSignInAt: null,
  lastActiveAt: null,
};

function showUser(dates: Partial<AdminUser>) {
  render(
    <TooltipProvider>
      <DataTable
        columns={columnsFor("me", ignore)}
        data={[{ ...NEVER_SEEN, ...dates }]}
        isLoading={false}
        isShowingPreviousRows={false}
        emptyStates={{
          filtered: { title: "", description: "" },
          empty: { icon: UsersIcon, title: "", description: "" },
        }}
        hasActiveFilters={false}
        onClearFilters={ignore}
        pageCount={1}
        totalCount={1}
        pagination={{ pageIndex: 0, pageSize: 10 }}
        onPaginationChange={ignore}
      />
    </TooltipProvider>,
  );
}

afterEach(() => vi.useRealTimers());

it("gives each exact date to the keyboard and to a screen reader", () => {
  showUser({
    lastActiveAt: before(10.5 * MINUTE),
    lastSignInAt: before(20.5 * MINUTE),
    createdAt: before(30.5 * MINUTE),
  });
  for (const minutes of [10, 20, 30]) {
    const date = screen.getByRole("button", { name: `${minutes} minutes ago` });
    act(() => date.focus());
    expect(date).toHaveAccessibleDescription(/\w{3} \d{1,2}, \d{4}, \d{1,2}:\d{2}/);
  }
});

it("does not call a recent login active", () => {
  showUser({ lastSignInAt: before(MINUTE) });
  expect(screen.queryByText("Active now")).toBeNull();
});

it("stops saying that a person is active when two minutes pass without news", () => {
  vi.useFakeTimers();
  showUser({ lastActiveAt: before(MINUTE), lastSignInAt: before(10.1 * MINUTE) });
  expect(screen.getByText("Active now")).toBeVisible();

  act(() => vi.advanceTimersByTime(MINUTE + 1000));
  expect(screen.queryByText("Active now")).toBeNull();
  expect(screen.getByText("2 minutes ago")).toBeVisible();
  expect(screen.getByText("11 minutes ago")).toBeVisible();
});
