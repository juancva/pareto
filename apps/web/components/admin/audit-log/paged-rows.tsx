import { useMemo } from "react";
import { ScrollTextIcon } from "lucide-react";
import { useAdminAuditLog } from "@repo/hooks";

import { columnsFor } from "@/app/(app)/admin/audit-log/columns";
import { AuditLogDetailSheet } from "@/components/admin/audit-log/detail-sheet";
import type { AuditLogFilterState } from "@/components/admin/audit-log/use-audit-log-filters";
import { useEntryDetail } from "@/components/admin/audit-log/use-entry-detail";
import { DataTable } from "@/components/data-table/data-table";
import { LoadedContent } from "@/components/loaded-content";
import { useCursorPages } from "@/lib/data-table/use-cursor-pages";

export function AuditLogPagedRows({ filterState }: { filterState: AuditLogFilterState }) {
  const { params, filters, page, changePage, hasActiveFilters, clearFilters, changePageSize } =
    filterState;
  const { cursor, pageIndex, goToPage } = useCursorPages(JSON.stringify(params), {
    page,
    onPageChange: changePage,
  });
  const pageSize = filters["page-size"];
  const query = useAdminAuditLog({ ...params, cursor });
  const { data, isPlaceholderData } = query;
  const { openEntry, sheet } = useEntryDetail(data?.data);
  const columns = useMemo(() => columnsFor(openEntry), [openEntry]);
  const hasNextPage = data?.hasMore && !isPlaceholderData;

  return (
    <>
      <LoadedContent name="the audit log" query={query}>
        <DataTable
          columns={columns}
          data={data?.data ?? []}
          isLoading={!data}
          isShowingPreviousRows={isPlaceholderData}
          emptyStates={{
            filtered: {
              title: "No matching entries",
              description: "Try fewer filters or a different search.",
              onClear: clearFilters,
            },
            empty: {
              icon: ScrollTextIcon,
              title: "No activity yet",
              description: "Changes to accounts, organizations and settings show up here.",
            },
          }}
          hasActiveFilters={hasActiveFilters}
          pagination={{ pageIndex, pageSize }}
          pageCount={pageIndex + (hasNextPage ? 2 : 1)}
          totalCount={data?.totalCount ?? undefined}
          shownByCursor={{
            rowCount: isPlaceholderData ? 0 : (data?.data.length ?? 0),
            isTotalEstimated: !hasActiveFilters,
          }}
          onPaginationChange={(wanted) => {
            if (wanted.pageSize !== pageSize) changePageSize(wanted.pageSize);
            else goToPage(wanted.pageIndex, data?.nextCursor ?? null);
          }}
        />
      </LoadedContent>
      <AuditLogDetailSheet {...sheet} />
    </>
  );
}
