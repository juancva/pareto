import { type ComponentProps, useState } from "react";
import Link from "next/link";

import type { EmailKey } from "@/lib/emails/email-templates";
import { emailEditorPath } from "@/lib/routes";

interface EmailLinkProps extends Omit<ComponentProps<typeof Link>, "href" | "prefetch"> {
  emailKey: EmailKey;
}

export function EmailLink({ emailKey, ...props }: EmailLinkProps) {
  const [isNext, setIsNext] = useState(false);
  const loadWhole = () => setIsNext(true);

  return (
    <Link
      {...props}
      href={emailEditorPath(emailKey)}
      prefetch={isNext || null}
      onPointerEnter={loadWhole}
      onFocus={loadWhole}
    />
  );
}
