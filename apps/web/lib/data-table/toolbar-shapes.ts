export interface ToolbarShape {
  row: string;
  slots: Record<string, string>;
}

export const USERS_TOOLBAR = {
  row: "grid grid-cols-2 items-start gap-2 @min-[28rem]:flex @min-[28rem]:flex-wrap",
  slots: {
    search: "col-span-2 @min-[44rem]:w-40 @min-[44rem]:max-w-sm @min-[44rem]:grow",
    role: "@min-[28rem]:w-auto @min-[28rem]:flex-1 @min-[44rem]:w-36 @min-[44rem]:flex-none",
    status: "@min-[28rem]:w-auto @min-[28rem]:flex-1 @min-[44rem]:w-40 @min-[44rem]:flex-none",
    exportCsv: "@min-[28rem]:w-11 @min-[44rem]:ml-auto @min-[58rem]:w-32",
    invite: "@min-[28rem]:w-32",
  },
} satisfies ToolbarShape;

export const AUDIT_LOG_TOOLBAR = {
  row: "grid grid-cols-2 items-start gap-2 @3xl:flex @3xl:flex-wrap",
  slots: {
    search: "col-span-2 @3xl:w-40 @3xl:max-w-sm @3xl:grow",
    action: "@3xl:w-44",
    entityType: "@3xl:w-36",
    dates: "col-span-2 @3xl:w-60",
  },
} satisfies ToolbarShape;

export const EMAILS_TOOLBAR = {
  row: "flex min-w-0 flex-col gap-2 @min-[28rem]:flex-row @min-[28rem]:items-start",
  slots: { search: "@min-[28rem]:max-w-sm", category: "@min-[28rem]:w-56" },
} satisfies ToolbarShape;

export const MEMBERS_TOOLBAR = {
  row: "flex",
  slots: { search: "@min-[28rem]:max-w-sm" },
} satisfies ToolbarShape;
