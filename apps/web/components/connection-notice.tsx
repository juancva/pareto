"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { useOffline } from "next/offline";
import { WifiOff } from "lucide-react";
import { toAppError } from "@repo/db/errors";
import { cn } from "@repo/utils";
import { Button } from "@/components/ui/button";

type Retry = () => void;

type Wait = (retry: Retry) => () => void;

const WaitContext = createContext<Wait | null>(null);
const WaitingContext = createContext<ReadonlySet<Retry>>(new Set());

const FIRST_RETRY_MS = 3_000;
const LONGEST_RETRY_MS = 30_000;

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const [waiting, setWaiting] = useState<ReadonlySet<Retry>>(new Set());
  const wait = useCallback<Wait>((retry) => {
    setWaiting((all) => new Set(all).add(retry));
    return () => setWaiting((all) => new Set([...all].filter((other) => other !== retry)));
  }, []);

  return (
    <WaitContext value={wait}>
      <WaitingContext value={waiting}>{children}</WaitingContext>
    </WaitContext>
  );
}

export function useConnectionRetry(error: unknown, retry: Retry | undefined): boolean {
  const wait = useContext(WaitContext);
  const isOffline = useOffline();
  const wasOffline = useRef(false);
  const failures = useRef(0);
  const isLost =
    wait !== null && retry !== undefined && !!error && toAppError(error).code === "network";
  const tryAgain = useEffectEvent(() => retry?.());
  const tryAgainIfLost = useEffectEvent(() => isLost && retry?.());

  useEffect(() => {
    if (isLost) return wait?.(() => tryAgain());
  }, [isLost, wait]);

  useEffect(() => {
    if (wasOffline.current && !isOffline) tryAgainIfLost();
    wasOffline.current = isOffline;
  }, [isOffline]);

  useEffect(() => {
    if (!isLost) {
      failures.current = 0;
      return;
    }
    const pause = Math.min(FIRST_RETRY_MS * 2 ** failures.current, LONGEST_RETRY_MS);
    failures.current += 1;
    const timer = setTimeout(() => tryAgain(), pause);
    return () => clearTimeout(timer);
  }, [isLost, error]);

  return isLost;
}

export function ConnectionNotice({ className }: { className?: string }) {
  const waiting = useContext(WaitingContext);
  const isOffline = useOffline();

  return (
    <div role="status" className={cn("flex items-center gap-2 text-sm empty:hidden", className)}>
      {(isOffline || waiting.size > 0) && (
        <>
          <WifiOff aria-hidden className="text-muted-foreground size-4 shrink-0" />
          <span className="text-muted-foreground">
            Connection lost<span className="max-sm:sr-only">. Trying again...</span>
          </span>
          {waiting.size > 0 && (
            <Button variant="outline" size="sm" onClick={() => waiting.forEach((retry) => retry())}>
              Try now
            </Button>
          )}
        </>
      )}
    </div>
  );
}
