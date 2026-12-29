"use client";

import { useState, type ReactNode } from "react";
import { errorText } from "@repo/db/errors";
import { useHumanCheck } from "@/lib/auth/use-human-check";
import { reportFailure } from "@/lib/errors/report-failure";
import { useCooldown } from "@/lib/hooks/use-cooldown";

const SECONDS_BETWEEN_EMAILS = 60;

interface ResendOptions {
  source: string;
  send: (captchaToken?: string) => Promise<void>;
  onSent?: () => void;
}

interface Resend {
  resend: () => Promise<void>;
  isSending: boolean;
  wasSent: boolean;
  secondsLeft: number;
  problem: string | null;
  forgetProblem: () => void;
  humanCheck: ReactNode;
}

export function useResend({ source, send, onSent }: ResendOptions): Resend {
  const { humanCheck, asHuman } = useHumanCheck();
  const { remaining: secondsLeft, start } = useCooldown(SECONDS_BETWEEN_EMAILS);
  const [isSending, setIsSending] = useState(false);
  const [wasSent, setWasSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const resend = async () => {
    if (isSending || secondsLeft > 0) return;
    setIsSending(true);
    setWasSent(false);
    setProblem(null);
    try {
      await asHuman(send);
      onSent?.();
      setWasSent(true);
      start();
    } catch (error) {
      setProblem(errorText(reportFailure(source, error)));
    }
    setIsSending(false);
  };

  return {
    resend,
    isSending,
    wasSent,
    secondsLeft,
    problem,
    forgetProblem: () => setProblem(null),
    humanCheck,
  };
}
