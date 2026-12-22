"use client";

import { useActionState, useEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { confirmEmailLinkAction } from "@/lib/auth/confirm-action";

interface ConfirmLinkFormProps {
  buttonLabel: string;
  fields: Record<string, string>;
  warning?: ReactNode;
}

export function ConfirmLinkForm({ buttonLabel, fields, warning }: ConfirmLinkFormProps) {
  const [confirmed, confirm, isPending] = useActionState(confirmEmailLinkAction, null);

  useEffect(() => {
    if (confirmed) window.location.replace(confirmed.destination);
  }, [confirmed]);

  if (confirmed) {
    return (
      <Button asChild className="w-full">
        <a href={confirmed.destination}>Continue</a>
      </Button>
    );
  }

  return (
    <form action={confirm} className="flex flex-col gap-4">
      {!isPending && warning}
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "One moment..." : buttonLabel}
      </Button>
    </form>
  );
}
