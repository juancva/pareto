"use client";

import { useEffect, useState } from "react";
import { z } from "zod/v4";
import { callFunction } from "@repo/db/call-function";
import { errorText } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import type { EmailKey, EmailText } from "@/lib/emails/email-templates";
import { reportFailure } from "@/lib/errors/report-failure";

const PAUSE_IN_TYPING_MS = 400;

interface Preview {
  html: string | null;
  failure: string | null;
  isRefused: boolean;
}

const previewSchema = z.object({
  data: z.union([
    z.object({ html: z.string() }),
    z.object({ problems: z.array(z.object({ message: z.string() })) }),
  ]),
});

async function readPreview(key: EmailKey, content: string, signal: AbortSignal) {
  const body = { action: "preview", key, content: JSON.parse(content) };
  const reply = await callFunction("email-templates", body, signal);
  const { data } = parseReply(previewSchema, reply, "email-templates");
  if ("html" in data) return { html: data.html, failure: null, isRefused: false };
  return { failure: data.problems.map(({ message }) => message).join(" "), isRefused: true };
}

export function useEmailPreview(key: EmailKey, content: EmailText | null) {
  const [preview, setPreview] = useState<Preview>({ html: null, failure: null, isRefused: false });
  const [attempt, setAttempt] = useState(0);
  const written = content && JSON.stringify(content);

  useEffect(() => {
    if (!written) return;
    const request = new AbortController();
    const pause = setTimeout(async () => {
      try {
        const answer = await readPreview(key, written, request.signal);
        if (!request.signal.aborted) setPreview((shown) => ({ ...shown, ...answer }));
      } catch (error) {
        if (request.signal.aborted) return;
        reportFailure("email.preview", error, { key });
        setPreview((shown) => ({ ...shown, failure: errorText(error), isRefused: false }));
      }
    }, PAUSE_IN_TYPING_MS);
    return () => {
      clearTimeout(pause);
      request.abort();
    };
  }, [key, written, attempt]);

  return { ...preview, retry: () => setAttempt((count) => count + 1) };
}
