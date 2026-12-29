import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AuditLogEntry, AuditLogParams } from "@repo/hooks";
import { columns } from "@/app/(app)/admin/audit-logs/columns";
import { columnsFor } from "@/app/(app)/admin/users/columns";
import { AuditLogDetailSheet } from "@/components/admin/audit-log/detail-sheet";
import { AuditLogFilters } from "@/components/admin/audit-log/filters";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LocalDate } from "@/components/viewer-time";
import type { AdminUser } from "@repo/hooks";

const ALREADY_NEXT_DAY_IN_UTC = "2026-01-06T02:30:00.000Z";
const VIEWER_TIME_ZONE = "America/Bogota";

function auditTimestamp(): ReactElement {
  const cell = columns.find(({ id }) => id === "timestamp")?.cell;
  if (typeof cell !== "function") throw new Error("the timestamp column has no cell");
  const row = { original: { createdAt: ALREADY_NEXT_DAY_IN_UTC } as AuditLogEntry };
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
          "page-size": 10,
        },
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

function userCell(columnId: "last_active" | "last_login" | "joined"): ReactElement {
  const cell = columnsFor("me", () => undefined).find(({ id }) => id === columnId)?.cell;
  if (typeof cell !== "function") throw new Error(`the ${columnId} column has no cell`);
  const user = {
    lastActiveAt: ALREADY_NEXT_DAY_IN_UTC,
    lastSignInAt: ALREADY_NEXT_DAY_IN_UTC,
    createdAt: ALREADY_NEXT_DAY_IN_UTC,
  } as AdminUser;
  const content = cell({ row: { original: user } } as Parameters<typeof cell>[0]);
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

it.each([
  ["the last activity of a user", () => userCell("last_active")],
  ["the last login of a user", () => userCell("last_login")],
  ["the join date of a user", () => userCell("joined")],
])("%s hydrates when a minute passes after the server render", async (_name, element) => {
  vi.useFakeTimers({ toFake: ["Date"], now: secondsAfterTheDate(119) });
  const serverHtml = renderToString(element());
  vi.setSystemTime(secondsAfterTheDate(181));

  const { container, hydrationErrors } = await hydrate(element, serverHtml);

  expect(hydrationErrors).toEqual([]);
  expect(container.textContent).toMatch(/3 minutes ago/);
});

it.each([
  [6, /^6 days ago$/],
  [7, /^Jan 5, 2026$/],
])("shows the last login of %d days ago as %s", (days, text) => {
  vi.useFakeTimers({ toFake: ["Date"], now: secondsAfterTheDate(days * 86_400) });
  const { container } = render(userCell("last_login"));
  expect(container.textContent).toMatch(text);
});

it("shows the audit details in the zone of the viewer", () => {
  const entry = { action: "user.updated", createdAt: ALREADY_NEXT_DAY_IN_UTC } as AuditLogEntry;
  render(<AuditLogDetailSheet open onOpenChange={() => undefined} entry={entry} isOnPage />);
  expect(screen.getByText(/Mon, Jan 5, 2026, 9:30:00.PM/)).toBeTruthy();
});
