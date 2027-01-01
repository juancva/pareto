import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AuditLogEntry, AuditLogParams } from "@repo/hooks";
import { columnsFor as auditColumnsFor } from "@/app/(app)/admin/audit-logs/columns";
import { columnsFor } from "@/app/(app)/admin/users/columns";
import { AuditLogDetailSheet } from "@/components/admin/audit-log/detail-sheet";
import { AuditLogFilters } from "@/components/admin/audit-log/filters";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LocalDate } from "@/components/viewer-time";
import type { AdminUser } from "@repo/hooks";

const ALREADY_NEXT_DAY_IN_UTC = "2026-01-06T02:30:00.000Z";
const VIEWER_TIME_ZONE = "America/Bogota";

function auditTimestamp(): ReactElement {
  const cell = auditColumnsFor(() => undefined).find(({ id }) => id === "timestamp")?.cell;
  if (typeof cell !== "function") throw new Error("the timestamp column has no cell");
  const row = {
    original: { action: "user.updated", createdAt: ALREADY_NEXT_DAY_IN_UTC } as AuditLogEntry,
  };
  return cell({ row } as Parameters<typeof cell>[0]) as ReactElement;
}

function dateRangeFilter(): ReactElement {
  const ignore = () => undefined;
  return (
    <AuditLogFilters
      filterState={{
        filters: {
          action: null,
          "entity-type": null,
          "date-from": null,
          "date-to": null,
          page: 1,
          "page-size": 10,
        },
        page: 1,
        changePage: ignore,
        params: {} as AuditLogParams,
        hasActiveFilters: false,
        dateRange: { from: new Date(ALREADY_NEXT_DAY_IN_UTC) },
        searchBoxKey: 0,
        changeSearch: ignore,
        changeAction: ignore,
        changeEntityType: ignore,
        changeDateRange: ignore,
        changePageSize: ignore,
        clearFilters: ignore,
      }}
    />
  );
}

function lastLogin(): ReactElement {
  const cell = columnsFor("me", () => undefined).find(({ id }) => id === "last_login")?.cell;
  if (typeof cell !== "function") throw new Error("the last login column has no cell");
  const row = { original: { lastSignInAt: ALREADY_NEXT_DAY_IN_UTC } as AdminUser };
  const content = cell({ row } as Parameters<typeof cell>[0]);
  return <TooltipProvider>{content as ReactElement}</TooltipProvider>;
}

function secondsAfterTheDate(seconds: number): number {
  return new Date(ALREADY_NEXT_DAY_IN_UTC).getTime() + seconds * 1000;
}

async function hydrate(element: () => ReactElement, serverHtml: string) {
  const hydrationErrors: unknown[] = [];
  const container = document.createElement("div");
  document.body.append(container);
  container.innerHTML = serverHtml;
  await act(async () => {
    render(element(), {
      container,
      hydrate: true,
      onRecoverableError: (error) => hydrationErrors.push(error),
    });
  });
  return { container, hydrationErrors };
}

beforeEach(() => {
  const { resolvedOptions } = Intl.DateTimeFormat.prototype;
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
    this: Intl.DateTimeFormat,
  ) {
    return { ...resolvedOptions.call(this), timeZone: VIEWER_TIME_ZONE };
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it.each([
  ["an audit log row", auditTimestamp, /Jan 6, 2026, 2:30.AM/, /Jan 5, 2026, 9:30.PM/],
  ["the audit date filter", dateRangeFilter, /Jan 6, 2026/, /Jan 5, 2026/],
  [
    "the date of a legal page",
    () => <LocalDate iso={ALREADY_NEXT_DAY_IN_UTC} />,
    /January 6, 2026/,
    /January 5, 2026/,
  ],
])(
  "%s hydrates from UTC and then shows the day of the viewer",
  async (_name, element, inUtc, inViewerZone) => {
    const serverHtml = renderToString(element());
    expect(serverHtml).toMatch(inUtc);

    const { container, hydrationErrors } = await hydrate(element, serverHtml);

    expect(hydrationErrors).toEqual([]);
    expect(container.textContent).toMatch(inViewerZone);
  },
);

it("the date of a user hydrates when a minute passes after the server render", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: secondsAfterTheDate(119) });
  const serverHtml = renderToString(lastLogin());
  vi.setSystemTime(secondsAfterTheDate(181));

  const { container, hydrationErrors } = await hydrate(lastLogin, serverHtml);

  expect(hydrationErrors).toEqual([]);
  expect(container.textContent).toMatch(/3 minutes ago/);
});

it("shows the audit details in the zone of the viewer", () => {
  const entry = { action: "user.updated", createdAt: ALREADY_NEXT_DAY_IN_UTC } as AuditLogEntry;
  render(<AuditLogDetailSheet open onOpenChange={() => undefined} entry={entry} isOnPage />);
  expect(screen.getByText(/Mon, Jan 5, 2026, 9:30:00.PM/)).toBeTruthy();
});
