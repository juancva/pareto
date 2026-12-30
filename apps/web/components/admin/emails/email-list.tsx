"use client";

import { useEffect } from "react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useEmailTemplates } from "@repo/hooks";
import { cn } from "@repo/utils";
import { EmailLink } from "@/components/admin/emails/email-link";
import { LastEdit } from "@/components/admin/emails/last-edit";
import { NotInUseBadge } from "@/components/admin/emails/not-in-use-badge";
import { SendSwitch } from "@/components/admin/emails/send-switch";
import { LoadedSetting } from "@/components/admin/settings-tabs/loaded-setting";
import { DataTableSkeleton } from "@/components/data-table/data-table-skeleton";
import { OptionFilter } from "@/components/data-table/option-filter";
import { ResultsTable } from "@/components/data-table/results-table";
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
import { env } from "@/lib/env";
import { useSearchText } from "@/lib/hooks/use-search-text";

const CATEGORY_OPTIONS = EMAIL_CATEGORIES.map((value) => ({ value, label: value }));
const COLUMN_COUNT = 5;
const WIDE_ONLY = "hidden xl:table-cell";

const withoutAccents = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function useEmailFilters() {
  const [category, setCategory] = useQueryState(
    "category",
    parseAsStringLiteral(EMAIL_CATEGORIES).withOptions({ history: "replace" }),
  );
  const { search, searchBoxKey, changeSearch, clearSearch } = useSearchText();
  const wanted = withoutAccents(search.trim());

  return {
    category,
    changeCategory: (next: typeof category) => void setCategory(next),
    searchBoxKey,
    changeSearch,
    clear: () => {
      clearSearch();
      void setCategory(null);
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
          <ResultsTable
            header={<EmailColumns />}
            columnCount={COLUMN_COUNT}
            isShowingPreviousRows={false}
            noResults={found.length === 0 && "No emails match your search or category."}
            hasActiveFilters
            onClearFilters={filters.clear}
          >
            {found.map((email) => (
              <EmailRow key={email.key} email={email} />
            ))}
          </ResultsTable>
        ) : (
          <DataTableSkeleton columnCount={COLUMN_COUNT} />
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
