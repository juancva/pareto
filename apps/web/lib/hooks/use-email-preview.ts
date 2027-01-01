"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod/v4";
import { callFunction } from "@repo/db/call-function";
import { errorText } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import type { EmailKey, EmailText } from "@/lib/emails/email-templates";
import { reportFailure } from "@/lib/errors/report-failure";

const PAUSE_IN_TYPING_MS = 400;

interface Preview {
  html: string | null;
  problem: { message: string; error?: unknown; retry?: () => void } | null;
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
  if ("html" in data) return { html: data.html, problem: null };
  return { problem: { message: data.problems.map(({ message }) => message).join(" ") } };
}

export function useEmailPreview(key: EmailKey, content: EmailText | null) {
  const [preview, setPreview] = useState<Preview>({ html: null, problem: null });
  const [attempt, setAttempt] = useState(0);
  const lastRead = useRef<string>(null);
  const written = content && JSON.stringify(content);

  useEffect(() => {
    if (!written) return;
    const request = new AbortController();
    const isTyping = lastRead.current !== null && lastRead.current !== written;
    lastRead.current = written;
    const pause = setTimeout(
      async () => {
        try {
          const answer = await readPreview(key, written, request.signal);
          if (!request.signal.aborted) setPreview((shown) => ({ ...shown, ...answer }));
        } catch (error) {
          if (request.signal.aborted) return;
          reportFailure("email.preview", error, { key });
          const retry = () => setAttempt((count) => count + 1);
          setPreview((shown) => ({
            ...shown,
            problem: { message: errorText(error), error, retry },
          }));
        }
      },
      isTyping ? PAUSE_IN_TYPING_MS : 0,
    );
    return () => {
      clearTimeout(pause);
      request.abort();
    };
  }, [key, written, attempt]);

  return preview;
}
