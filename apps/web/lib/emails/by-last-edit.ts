import type { SortDirection } from "@/lib/data-table/sort-direction";
import type { EmailInUse } from "@/lib/emails/email-templates";

export function byLastEdit(direction: SortDirection) {
  return (first: EmailInUse, second: EmailInUse) => {
    if (!first.lastEdit || !second.lastEdit) {
      return Number(!first.lastEdit) - Number(!second.lastEdit);
    }
    const age = Date.parse(first.lastEdit.at) - Date.parse(second.lastEdit.at);
    return direction === "asc" ? age : -age;
  };
}
