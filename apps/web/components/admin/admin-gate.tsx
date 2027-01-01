"use client";

import { type ReactNode, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ERROR_TEXT, errorText } from "@repo/db/errors";

import { ErrorState } from "@/components/error-state";
import { toast } from "@/components/ui/sonner";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { useProfileLoss } from "@/lib/hooks/use-profile-loss";

export function AdminGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { seemsLost, isLost, error, isFetching, isPaused, refetch } = useProfileLoss(
    (profile) => profile?.appRole === "standard",
  );

  useEffect(() => {
    if (!isLost) return;
    toast.error("You are no longer an Admin.");
    router.replace(DEFAULT_AUTHENTICATED_ROUTE);
  }, [isLost, router]);

  if (!seemsLost) return children;
  const readFailed = error !== null || isPaused;
  if (isLost || isFetching || !readFailed) return null;
  return (
    <ErrorState
      title="Could not check your role"
      description={error ? errorText(error) : ERROR_TEXT.network}
      onRetry={() => refetch()}
    />
  );
}
