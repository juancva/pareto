import type { ExportedUser } from "@repo/hooks";
import { APP_ROLE_LABEL, statusLabel } from "@/lib/admin/utils";

const inUtc = (iso: string | null) => (iso ? new Date(iso).toISOString() : "");

const COLUMNS: readonly [name: string, valueOf: (user: ExportedUser) => string][] = [
  ["First name", (user) => user.first_name ?? ""],
  ["Last name", (user) => user.last_name ?? ""],
  ["Email", (user) => user.email],
  ["Role", (user) => APP_ROLE_LABEL[user.app_role]],
  ["Status", (user) => statusLabel(user.is_active)],
  ["Last active", (user) => inUtc(user.last_active_at)],
  ["Last login", (user) => inUtc(user.last_sign_in_at)],
  ["Joined", (user) => inUtc(user.created_at)],
];

const WHERE_A_CELL_COULD_OPEN_A_FORMULA = /(?<=^|[;\t\r\n])(?="*[=+\-@\t\r])/g;
const MARK_THAT_TELLS_EXCEL_IT_IS_UTF8 = "\uFEFF";

function toCell(value: string): string {
  const text = value.replace(WHERE_A_CELL_COULD_OPEN_A_FORMULA, "'");
  return `"${text.replaceAll('"', '""')}"`;
}

const toLine = (values: string[]) => `${values.map(toCell).join(",")}\r\n`;

export function usersCsv(users: ExportedUser[]): Blob {
  const lines = [
    COLUMNS.map(([name]) => name),
    ...users.map((user) => COLUMNS.map(([, valueOf]) => valueOf(user))),
  ].map(toLine);
  return new Blob([MARK_THAT_TELLS_EXCEL_IT_IS_UTF8, ...lines], { type: "text/csv;charset=utf-8" });
}
