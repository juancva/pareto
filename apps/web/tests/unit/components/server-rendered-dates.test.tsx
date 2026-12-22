import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AuditLogEntry } from "@repo/hooks";
import { columns } from "@/app/(app)/admin/audit-logs/columns";
import { AuditLogFilters } from "@/components/admin/audit-log/filters";
import { LastUpdatedCaption } from "@/components/last-updated-caption";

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
      filters={{
        search: null,
        "user-id": null,
        action: null,
        "entity-type": null,
        "date-from": ALREADY_NEXT_DAY_IN_UTC,
        "date-to": null,
      }}
      hasActiveFilters={false}
      dateRange={{ from: new Date(ALREADY_NEXT_DAY_IN_UTC) }}
      onSearchChange={ignore}
      onActionChange={ignore}
      onEntityTypeChange={ignore}
      onDateRangeChange={ignore}
      onClearFilters={ignore}
    />
  );
}

function legalPageCaption(): ReactElement {
  return (
    <LastUpdatedCaption
      updatedAt={ALREADY_NEXT_DAY_IN_UTC}
      layout="public"
      mode="absolute"
      absolutePreset="dateLong"
    />
  );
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
  vi.restoreAllMocks();
});

it.each([
  ["an audit log row", auditTimestamp, /Jan 6, 2026, 2:30.AM/, /Jan 5, 2026, 9:30.PM/],
  ["the audit date filter", dateRangeFilter, /Jan 6, 2026/, /Jan 5, 2026/],
  ["the caption of a legal page", legalPageCaption, /January 6, 2026/, /January 5, 2026/],
])(
  "%s hydrates from UTC and then shows the day of the viewer",
  async (_name, element, inUtc, inViewerZone) => {
    const hydrationErrors: unknown[] = [];
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(element());
    expect(container.textContent).toMatch(inUtc);

    await act(async () => {
      render(element(), {
        container,
        hydrate: true,
        onRecoverableError: (error) => hydrationErrors.push(error),
      });
    });

    expect(hydrationErrors).toEqual([]);
    expect(container.textContent).toMatch(inViewerZone);
  },
);
