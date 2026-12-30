"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod/v4";
import { callFunction } from "@repo/db/call-function";
import { parseReply } from "@repo/db/parse-reply";
import { emailTemplateKeys, readLatestOnConflict } from "@repo/hooks";
import type { EmailContent, EmailKey } from "@/lib/emails/email-templates";
import { reportFailure } from "@/lib/errors/report-failure";

const savedSchema = z.object({ data: z.object({ version: z.int().positive() }) });

export interface EmailToSave {
  key: EmailKey;
  name: string;
  version: number;
  content: EmailContent;
}

export function useSaveEmail(onSaved: (version: number, saved: EmailToSave) => void) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (email: EmailToSave) =>
      readLatestOnConflict(queryClient, emailTemplateKeys.all, async () => {
        const reply = await callFunction("email-templates", { action: "save", ...email });
        return parseReply(savedSchema, reply, "email-templates").data;
      }),
    onSuccess: ({ version }, saved) => {
      onSaved(version, saved);
      void queryClient.invalidateQueries({ queryKey: emailTemplateKeys.all });
    },
    onError: (error, { key }) => reportFailure("email.save", error, { key }),
  });
}
