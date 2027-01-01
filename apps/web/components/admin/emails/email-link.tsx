import type { ComponentProps } from "react";

import { EagerLink } from "@/components/eager-link";
import type { EmailKey } from "@/lib/emails/email-templates";
import { emailEditorPath } from "@/lib/routes";

interface EmailLinkProps extends Omit<ComponentProps<typeof EagerLink>, "href" | "prefetch"> {
  emailKey: EmailKey;
}

export function EmailLink({ emailKey, ...props }: EmailLinkProps) {
  return <EagerLink {...props} href={emailEditorPath(emailKey)} />;
}
