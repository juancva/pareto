"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Script from "next/script";
import { useTheme } from "next-themes";
import { createHumanProof, type HumanProof } from "@/lib/auth/human-proof";
import { readTurnstileSiteKey, TURNSTILE_ORIGIN } from "@/lib/auth/turnstile";

export type SendAsHuman = <T>(send: (captchaToken?: string) => Promise<T>) => Promise<T>;

interface HumanCheck {
  humanCheck: ReactNode;
  asHuman: SendAsHuman;
}

export function useHumanCheck(): HumanCheck {
  const siteKey = readTurnstileSiteKey();
  const [proof] = useState(createHumanProof);
  const [round, setRound] = useState(0);

  const asHuman: SendAsHuman = async (send) => {
    if (!siteKey) return send();
    const captchaToken = await proof.take();
    try {
      return await send(captchaToken);
    } finally {
      setRound((current) => current + 1);
    }
  };

  return {
    humanCheck: siteKey && <HumanCheckBox siteKey={siteKey} proof={proof} round={round} />,
    asHuman,
  };
}

interface HumanCheckBoxProps {
  siteKey: string;
  proof: HumanProof;
  round: number;
}

function HumanCheckBox({ siteKey, proof, round }: HumanCheckBoxProps) {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === "dark" ? "dark" : "light";
  const box = useRef<HTMLDivElement>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [asksThePerson, setAsksThePerson] = useState(false);

  useEffect(() => {
    if (!isLoaded || !box.current) return;
    const widgetId = window.turnstile?.render(box.current, {
      sitekey: siteKey,
      appearance: "interaction-only",
      size: "flexible",
      theme,
      "response-field": false,
      callback: proof.solved,
      "expired-callback": proof.expired,
      "error-callback": proof.failed,
      "unsupported-callback": proof.failed,
      "before-interactive-callback": () => setAsksThePerson(true),
    });
    return () => {
      proof.expired();
      setAsksThePerson(false);
      if (widgetId) window.turnstile?.remove(widgetId);
    };
  }, [isLoaded, siteKey, theme, proof, round]);

  const start = () => (window.turnstile ? setIsLoaded(true) : proof.failed());

  return (
    <>
      <Script
        src={`${TURNSTILE_ORIGIN}/turnstile/v0/api.js?render=explicit`}
        onLoad={start}
        onReady={start}
        onError={proof.failed}
      />
      <p role="status" className="sr-only">
        {asksThePerson && "Confirm that you are human to continue."}
      </p>
      <div ref={box} data-testid="human-check" className={asksThePerson ? undefined : "absolute"} />
    </>
  );
}
