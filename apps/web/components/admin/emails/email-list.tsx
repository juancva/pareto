"use client";

import { useEffect } from "react";
import { MailIcon } from "lucide-react";
import { parseAsStringLiteral, useQueryStates } from "nuqs";
import type { PaginationState, SortingState } from "@tanstack/react-table";
import { useEmailTemplates } from "@repo/hooks";
import { EMAIL_COLUMNS } from "@/components/admin/emails/email-columns";
import { LoadedSetting } from "@/components/admin/settings-tabs/loaded-setting";
import { DataTable } from "@/components/data-table/data-table";
import { OptionFilter } from "@/components/data-table/option-filter";
import type { TableEmptyStates } from "@/components/data-table/results-table";
import { SearchInput } from "@/components/data-table/search-input";
import { LoadedContent } from "@/components/loaded-content";
import { preloadEmailEditor } from "@/components/rich-text-editor";
import {
  EMAIL_CATEGORIES,
  EMAIL_SEND_SETTINGS,
  type EmailInUse,
  emailsInUse,
  emailTemplate,
} from "@/lib/emails/email-templates";
import { byLastEdit } from "@/lib/emails/by-last-edit";
import { localPage } from "@/lib/data-table/local-page";
import { parseAsPage, parseAsPageSize } from "@/lib/data-table/page-size";
import { useSearchText } from "@/lib/hooks/use-search-text";

const CATEGORY_OPTIONS = EMAIL_CATEGORIES.map((value) => ({ value, label: value }));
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

const SORTED_COLUMN = "last-edited";

const withoutAccents = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function useEmailFilters() {
  const [{ category, page, "page-size": pageSize, "sort-dir": sortDir }, setFilters] =
    useQueryStates(
      {
        category: parseAsStringLiteral(EMAIL_CATEGORIES),
        page: parseAsPage,
        "page-size": parseAsPageSize,
        "sort-dir": parseAsStringLiteral(["asc", "desc"]),
      },
      { history: "replace" },
    );
  const { search, searchBoxKey, changeSearch, clearSearch } = useSearchText();
  const wanted = withoutAccents(search.trim());

  return {
    areActive: category !== null || wanted !== "",
    category,
    changeCategory: (next: typeof category) => void setFilters({ category: next, page: null }),
    pagination: { pageIndex: page - 1, pageSize },
    changePagination: ({ pageIndex, pageSize: size }: PaginationState) =>
      void setFilters({ page: pageIndex + 1, "page-size": size }),
    sortDir,
    sorting: sortDir ? [{ id: SORTED_COLUMN, desc: sortDir === "desc" }] : [],
    changeSorting: ([column]: SortingState) =>
      void setFilters({ "sort-dir": column ? (column.desc ? "desc" : "asc") : null, page: null }),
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
  const found = emailsInUse(query.data ?? [])
    .filter(filters.matches)
    .map((email) => ({ ...email, id: email.key }));
  const sorted = filters.sortDir ? found.toSorted(byLastEdit(filters.sortDir)) : found;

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
        <DataTable
          columns={EMAIL_COLUMNS}
          {...localPage(sorted, filters.pagination)}
          isLoading={!query.data}
          emptyStates={EMPTY_STATES}
          hasActiveFilters={filters.areActive}
          onClearFilters={filters.clear}
          onPaginationChange={filters.changePagination}
          sorting={filters.sorting}
          onSortingChange={filters.changeSorting}
        />
      </LoadedContent>
    </div>
  );
}
