"use client";

import { useState } from "react";
import type { VariablePlace } from "@/components/rich-text-editor";
import type { EmailTextField } from "@/lib/emails/email-templates";

export function useVariableTarget() {
  const [endOfText, setEndOfText] = useState<VariablePlace | null>(null);
  const [lastUsed, setLastUsed] = useState<{ field: EmailTextField; place: VariablePlace }>();
  const usable = () => (lastUsed?.place.isGone() ? undefined : lastUsed);

  return {
    field: usable()?.field ?? "body",
    insert: (code: string) => (usable()?.place ?? endOfText)?.insert(code),
    setEndOfText,
    onFocus: (field: EmailTextField) => (place: VariablePlace) => setLastUsed({ field, place }),
  };
}
