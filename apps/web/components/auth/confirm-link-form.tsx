"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { confirmEmailLinkAction } from "@/lib/auth/confirm-action";

interface ConfirmLinkFormProps {
  buttonLabel: string;
  fields: Record<string, string>;
}

export function ConfirmLinkForm({ buttonLabel, fields }: ConfirmLinkFormProps) {
  const [confirmed, confirm, isPending] = useActionState(confirmEmailLinkAction, null);
  const isLeaving = isPending || confirmed !== null;

  useEffect(() => {
    if (confirmed) window.location.replace(confirmed.destination);
  }, [confirmed]);

  return (
    <form action={confirm}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" className="w-full" disabled={isLeaving}>
        {isLeaving ? "One moment..." : buttonLabel}
      </Button>
    </form>
  );
}
