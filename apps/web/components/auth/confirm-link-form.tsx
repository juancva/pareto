"use client";

import { useActionState, useEffect, type ReactNode } from "react";
import { Mail } from "lucide-react";
import { ContinuingAcceptsTerms } from "@/components/auth/terms-consent";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ConfirmLink } from "@/lib/auth/confirm-link";
import { redeemConfirmLink, type RedeemedLink } from "@/lib/auth/redeem-confirm-link";

interface ConfirmLinkFormProps {
  buttonLabel: string;
  link: ConfirmLink;
  shownVersions: string | null;
  warning?: ReactNode;
}

export function ConfirmLinkForm({
  buttonLabel,
  link,
  shownVersions,
  warning,
}: ConfirmLinkFormProps) {
  const [redeemed, redeem, isPending] = useActionState<RedeemedLink | null>(
    () => redeemConfirmLink(link, shownVersions),
    null,
  );

  const destination = redeemed && "destination" in redeemed ? redeemed.destination : null;

  useEffect(() => {
    if (destination) window.location.replace(destination);
  }, [destination]);

  if (redeemed && "otherAddressPending" in redeemed) {
    return (
      <Alert role="status">
        <Mail className="h-4 w-4" aria-hidden="true" />
        <AlertDescription>
          This address is confirmed. To finish the change, open the link we sent to your other
          address. Your current address stays active until then.
        </AlertDescription>
      </Alert>
    );
  }

  if (destination) {
    return (
      <Button asChild className="w-full">
        <a href={destination}>Continue</a>
      </Button>
    );
  }

  return (
    <form action={redeem} className="flex flex-col gap-4">
      {!isPending && warning}
      {shownVersions && <ContinuingAcceptsTerms shownVersions={shownVersions} />}
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "One moment..." : buttonLabel}
      </Button>
    </form>
  );
}
