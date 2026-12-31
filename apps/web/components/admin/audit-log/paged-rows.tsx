import { useRef } from "react";
import { useAdminAuditLogs } from "@repo/hooks";

import { AuditLogDetailSheet } from "@/components/admin/audit-log/detail-sheet";
import { AUDIT_LOG_CELL_CLASSES, AuditLogRowsTable } from "@/components/admin/audit-log/rows-table";
import type { AuditLogFilterState } from "@/components/admin/audit-log/use-audit-log-filters";
import { useEntryDetail } from "@/components/admin/audit-log/use-entry-detail";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { LoadedContent } from "@/components/loaded-content";
import { useCursorPages } from "@/lib/data-table/use-cursor-pages";

const DOUBLE_TAP_MS = 500;

function useSecondTapOfAPageChange() {
  const changedAt = useRef(-Infinity);

  return {
    beforeChange: (changePage: () => void) => {
      changedAt.current = performance.now();
      changePage();
    },
    isSecondTap: () => performance.now() - changedAt.current < DOUBLE_TAP_MS,
  };
}

export function AuditLogPagedRows({ filterState }: { filterState: AuditLogFilterState }) {
  const { params, filters, hasActiveFilters, clearFilters, changePageSize } = filterState;
  const pages = useCursorPages(JSON.stringify(params));
  const { beforeChange, isSecondTap } = useSecondTapOfAPageChange();
  const pageSize = filters["page-size"];
  const query = useAdminAuditLogs({ ...params, cursor: pages.cursor });
  const { data, isPlaceholderData } = query;
  const { openEntry, sheet } = useEntryDetail(data?.data);

  return (
    <>
      <LoadedContent name="the audit log" query={query}>
        {!data && <DataTableSkeleton cellClasses={AUDIT_LOG_CELL_CLASSES} />}
        {data && (
          <>
            <AuditLogRowsTable
              entries={data.data}
              isShowingPreviousRows={isPlaceholderData}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={clearFilters}
              onRowOpen={(entry, openedFrom) => {
                if (!isSecondTap()) openEntry(entry, openedFrom);
              }}
            />
            <DataTablePagination
              pagination={{ pageIndex: pages.pageIndex, pageSize }}
              pageCount={pages.pageIndex + (data.hasMore && !isPlaceholderData ? 2 : 1)}
              totalCount={data.totalCount ?? pages.countedTotal}
              shownByCursor={{ rowCount: data.data.length, isTotalEstimated: !hasActiveFilters }}
              onPaginationChange={(wanted) => {
                if (wanted.pageSize !== pageSize) changePageSize(wanted.pageSize);
                else beforeChange(() => pages.goToPage(wanted.pageIndex, data));
              }}
            />
          </>
        )}
      </LoadedContent>
      <AuditLogDetailSheet {...sheet} />
    </>
  );
}
