"use client";

import { useEffect, useState } from "react";
import type { VariablePlace } from "@/components/rich-text-editor";
import type { EmailTextField } from "@/lib/emails/email-templates";

export function useVariableTarget() {
  const [endOfText, setEndOfText] = useState<VariablePlace | null>(null);
  const [lastUsed, setLastUsed] = useState<{ field: EmailTextField; place: VariablePlace }>();

  useEffect(() => lastUsed?.place.onGone(() => setLastUsed(undefined)), [lastUsed]);

  return {
    field: lastUsed?.field ?? "body",
    insert: (code: string) => (lastUsed?.place ?? endOfText)?.insert(code),
    setEndOfText,
    onFocus: (field: EmailTextField) => (place: VariablePlace) => setLastUsed({ field, place }),
  };
}
