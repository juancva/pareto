import { useRef } from "react";
import { errorText } from "@repo/db/errors";
import { useAdminAuditLogs, type AuditLogParams, type AuditLogEntry } from "@repo/hooks";

import { AuditLogRowsTable } from "@/components/admin/audit-log/rows-table";
import { UnavailableUserId } from "@/components/admin/audit-log/unavailable-user-id";
import type { useAuditLogFilters } from "@/components/admin/audit-log/use-audit-log-filters";
import { CursorPagination } from "@/components/data-table/cursor-pagination";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { ErrorState } from "@/components/error-state";
import { useCursorPages } from "@/lib/data-table/use-cursor-pages";

const DOUBLE_TAP_MS = 500;

function useSecondTapOfAPageChange() {
  const changedAt = useRef(-Infinity);

  return {
    beforeChange: (changePage: () => void) => () => {
      changedAt.current = performance.now();
      changePage();
    },
    isSecondTap: () => performance.now() - changedAt.current < DOUBLE_TAP_MS,
  };
}

interface AuditLogPagedRowsProps {
  params: AuditLogParams;
  filterState: ReturnType<typeof useAuditLogFilters>;
  onRowOpen: (entry: AuditLogEntry, row: HTMLTableRowElement) => void;
}

export function AuditLogPagedRows({ params, filterState, onRowOpen }: AuditLogPagedRowsProps) {
  const { filters, hasActiveFilters, clearFilters, changePageSize } = filterState;
  const pages = useCursorPages(JSON.stringify(params));
  const { beforeChange, isSecondTap } = useSecondTapOfAPageChange();
  const { data, isError, error, isPlaceholderData, refetch } = useAdminAuditLogs({
    ...params,
    cursor: pages.cursor,
  });

  if (isError) {
    return (
      <ErrorState
        title="Could not load the audit log"
        description={errorText(error)}
        onRetry={() => refetch()}
      />
    );
  }
  if (data === null && !isPlaceholderData)
    return <UnavailableUserId onClearFilters={clearFilters} />;
  if (!data) return <DataTableSkeleton columnCount={4} />;

  return (
    <>
      <AuditLogRowsTable
        entries={data.data}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
        onRowOpen={(entry, row) => {
          if (!isSecondTap()) onRowOpen(entry, row);
        }}
      />
      <CursorPagination
        pageIndex={pages.depth}
        hasNext={data.hasMore && !isPlaceholderData}
        onPrevious={beforeChange(pages.goToPrevious)}
        onNext={beforeChange(() => pages.goToNext(data))}
        onGoToFirst={beforeChange(pages.goToFirst)}
        currentCount={data.data.length}
        totalCount={data.totalCount ?? pages.totalCount}
        pageSize={filters["page-size"]}
        onPageSizeChange={changePageSize}
      />
    </>
  );
}
