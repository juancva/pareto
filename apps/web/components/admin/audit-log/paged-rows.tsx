import { useRef } from "react";
import { useAdminAuditLogs, type AuditLogParams } from "@repo/hooks";

import { AuditLogDetailSheet } from "@/components/admin/audit-log/detail-sheet";
import { AuditLogRowsTable } from "@/components/admin/audit-log/rows-table";
import { UnavailableUserId } from "@/components/admin/audit-log/unavailable-user-id";
import type { useAuditLogFilters } from "@/components/admin/audit-log/use-audit-log-filters";
import { useEntryDetail } from "@/components/admin/audit-log/use-entry-detail";
import { CursorPagination } from "@/components/data-table/cursor-pagination";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { LoadedContent } from "@/components/loaded-content";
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
}

export function AuditLogPagedRows({ params, filterState }: AuditLogPagedRowsProps) {
  const { filters, hasActiveFilters, clearFilters, changePageSize } = filterState;
  const pages = useCursorPages(JSON.stringify(params));
  const { beforeChange, isSecondTap } = useSecondTapOfAPageChange();
  const query = useAdminAuditLogs({ ...params, cursor: pages.cursor });
  const { data, isPlaceholderData } = query;
  const { openEntry, sheet } = useEntryDetail(data?.data);
  const isUserIdUnavailable = data === null && !isPlaceholderData;

  return (
    <>
      <LoadedContent name="the audit log" query={query}>
        {isUserIdUnavailable && <UnavailableUserId onClearFilters={clearFilters} />}
        {!data && !isUserIdUnavailable && <DataTableSkeleton columnCount={4} />}
        {data && (
          <>
            <AuditLogRowsTable
              entries={data.data}
              isShowingPreviousRows={isPlaceholderData}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={clearFilters}
              onRowOpen={(entry, row) => {
                if (!isSecondTap()) openEntry(entry, row);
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
        )}
      </LoadedContent>
      <AuditLogDetailSheet {...sheet} />
    </>
  );
}
