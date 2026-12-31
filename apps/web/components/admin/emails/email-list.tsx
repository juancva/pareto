"use client";

import { useEffect } from "react";
import { MailIcon } from "lucide-react";
import { parseAsStringLiteral, useQueryStates } from "nuqs";
import type { PaginationState } from "@tanstack/react-table";
import { useEmailTemplates } from "@repo/hooks";
import { cn } from "@repo/utils";
import { EmailLink } from "@/components/admin/emails/email-link";
import { LastEdit } from "@/components/admin/emails/last-edit";
import { NotInUseBadge } from "@/components/admin/emails/not-in-use-badge";
import { SendSwitch } from "@/components/admin/emails/send-switch";
import { LoadedSetting } from "@/components/admin/settings-tabs/loaded-setting";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { OptionFilter } from "@/components/data-table/option-filter";
import { ResultsTable, type TableEmptyStates } from "@/components/data-table/results-table";
import { SearchInput } from "@/components/data-table/search-input";
import { LoadedContent } from "@/components/loaded-content";
import { preloadEmailEditor } from "@/components/rich-text-editor";
import { TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LocalDateTime } from "@/components/viewer-time";
import {
  EMAIL_CATEGORIES,
  EMAIL_SEND_SETTINGS,
  type EmailInUse,
  emailsInUse,
  emailTemplate,
  subjectAsSent,
} from "@/lib/emails/email-templates";
import { parseAsPage, parseAsPageSize } from "@/lib/data-table/page-size";
import { env } from "@/lib/env";
import { useSearchText } from "@/lib/hooks/use-search-text";

const CATEGORY_OPTIONS = EMAIL_CATEGORIES.map((value) => ({ value, label: value }));
const WIDE_ONLY = "hidden xl:table-cell";
const CELL_CLASSES = [undefined, WIDE_ONLY, WIDE_ONLY, WIDE_ONLY, undefined];
const EMPTY_STATES: TableEmptyStates = {
  filtered: {
    title: "No matching emails",
    description: "Try another word or pick a different category.",
  },
  empty: {
    icon: MailIcon,
    title: "No emails yet",
    description: "The emails that the app sends show up here.",
  },
};

const withoutAccents = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function useEmailFilters() {
  const [{ category, page, "page-size": pageSize }, setFilters] = useQueryStates(
    {
      category: parseAsStringLiteral(EMAIL_CATEGORIES),
      page: parseAsPage,
      "page-size": parseAsPageSize,
    },
    { history: "replace" },
  );
  const { search, searchBoxKey, changeSearch, clearSearch } = useSearchText();
  const wanted = withoutAccents(search.trim());

  return {
    category,
    changeCategory: (next: typeof category) => void setFilters({ category: next, page: null }),
    pagination: { pageIndex: page - 1, pageSize },
    changePagination: ({ pageIndex, pageSize: size }: PaginationState) =>
      void setFilters({ page: pageIndex + 1, "page-size": size }),
    searchBoxKey,
    changeSearch: (text: string) => {
      changeSearch(text);
      void setFilters({ page: null });
    },
    clear: () => {
      clearSearch();
      void setFilters({ category: null, page: null });
    },
    matches: ({ key, written }: EmailInUse) => {
      const template = emailTemplate(key);
      const names = [written.name, template.name];
      return (
        (category === null || template.category === category) &&
        names.some((name) => withoutAccents(name).includes(wanted))
      );
    },
  };
}

export function EmailList() {
  const query = useEmailTemplates();
  const filters = useEmailFilters();
  const found = query.data && emailsInUse(query.data).filter(filters.matches);
  const { pageSize } = filters.pagination;
  const pageCount = Math.ceil((found?.length ?? 0) / pageSize);
  const pageIndex = Math.min(filters.pagination.pageIndex, Math.max(0, pageCount - 1));
  const pagination = { pageIndex, pageSize };
  const shown = found?.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize) ?? [];

  useEffect(() => void preloadEmailEditor(), []);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start">
        <SearchInput
          key={filters.searchBoxKey}
          onChange={filters.changeSearch}
          placeholder="Search by name..."
          aria-label="Search emails"
          className="lg:max-w-sm"
        />
        <OptionFilter
          label="Filter by category"
          allLabel="All categories"
          value={filters.category}
          options={CATEGORY_OPTIONS}
          onChange={filters.changeCategory}
          className="lg:w-56"
        />
      </div>
      {EMAIL_SEND_SETTINGS.map((settingKey) => (
        <LoadedSetting key={settingKey} name="the status of the emails" settingKey={settingKey}>
          {() => null}
        </LoadedSetting>
      ))}
      <LoadedContent name="the emails" query={query}>
        {found ? (
          <>
            <ResultsTable
              header={<EmailColumns />}
              cellClasses={CELL_CLASSES}
              pageIndex={pageIndex}
              isShowingPreviousRows={false}
              emptyStates={EMPTY_STATES}
              hasActiveFilters
              onClearFilters={filters.clear}
            >
              {shown.map((email) => (
                <EmailRow key={email.key} email={email} />
              ))}
            </ResultsTable>
            <DataTablePagination
              pagination={pagination}
              pageCount={pageCount}
              totalCount={found.length}
              onPaginationChange={filters.changePagination}
            />
          </>
        ) : (
          <DataTableSkeleton cellClasses={CELL_CLASSES} />
        )}
      </LoadedContent>
    </div>
  );
}

function EmailColumns() {
  return (
    <TableHeader>
      <TableRow suppressHover>
        <TableHead>Email</TableHead>
        <TableHead className={WIDE_ONLY}>Subject</TableHead>
        <TableHead className={WIDE_ONLY}>Category</TableHead>
        <TableHead className={WIDE_ONLY}>Last edited</TableHead>
        <TableHead className="text-right">Status</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function EmailRow({ email }: { email: EmailInUse }) {
  const { key, written, hasError, lastEdit } = email;
  const { category, trigger } = emailTemplate(key);
  const subject = subjectAsSent(key, written.subject, env.NEXT_PUBLIC_SITE_URL);

  return (
    <TableRow className="relative">
      <TableCell className="whitespace-normal">
        <div className="grid justify-items-start gap-1 wrap-anywhere">
          <EmailLink
            emailKey={key}
            className="focus-visible:after:ring-ring font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset"
          >
            {written.name}
          </EmailLink>
          {hasError && <NotInUseBadge />}
          <span className="text-muted-foreground text-xs">{trigger}</span>
          <div className="text-muted-foreground grid gap-1 text-xs xl:hidden">
            <span className="text-foreground text-sm">{subject}</span>
            <span>{category}</span>
            <span>
              <LastEdit lastEdit={lastEdit} />
            </span>
          </div>
        </div>
      </TableCell>
      <TableCell className={cn(WIDE_ONLY, "wrap-anywhere whitespace-normal")}>{subject}</TableCell>
      <TableCell className={WIDE_ONLY}>{category}</TableCell>
      <TableCell className={WIDE_ONLY}>
        {lastEdit ? (
          <div className="grid">
            <LocalDateTime iso={lastEdit.at} />
            <span className="text-muted-foreground max-w-48 truncate text-xs">{lastEdit.by}</span>
          </div>
        ) : (
          <LastEdit lastEdit={null} />
        )}
      </TableCell>
      <TableCell>
        <div className="relative z-10 flex justify-end">
          <SendSwitch email={email} />
        </div>
      </TableCell>
    </TableRow>
  );
}
