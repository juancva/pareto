"use client";

import { useActionState, useEffect, type ReactNode } from "react";
import { Mail } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { confirmEmailLinkAction } from "@/lib/auth/confirm-action";

interface ConfirmLinkFormProps {
  buttonLabel: string;
  fields: Record<string, string>;
  warning?: ReactNode;
  terms?: ReactNode;
}

export function ConfirmLinkForm({ buttonLabel, fields, warning, terms }: ConfirmLinkFormProps) {
  const [confirmed, confirm, isPending] = useActionState(confirmEmailLinkAction, null);

  const destination = confirmed && "destination" in confirmed ? confirmed.destination : null;

  useEffect(() => {
    if (destination) window.location.replace(destination);
  }, [destination]);

  if (confirmed && "otherAddressPending" in confirmed) {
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
    <form action={confirm} className="flex flex-col gap-4">
      {!isPending && warning}
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {terms}
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "One moment..." : buttonLabel}
      </Button>
    </form>
  );
}
