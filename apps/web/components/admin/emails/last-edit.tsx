import type { EmailInUse } from "@/lib/emails/email-templates";
import { LocalDateTime } from "@/components/viewer-time";

export function LastEdit({ lastEdit }: Pick<EmailInUse, "lastEdit">) {
  if (!lastEdit) return <>Never edited</>;
  return (
    <>
      Last edited <LocalDateTime iso={lastEdit.at} /> by {lastEdit.by}
    </>
  );
}
