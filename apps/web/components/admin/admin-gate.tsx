"use client";

import { type ReactNode, useEffect } from "react";
import { useRouter } from "next/navigation";
import { errorText } from "@repo/db/errors";

import { ErrorState } from "@/components/error-state";
import { toast } from "@/components/ui/sonner";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { useProfileReadHere } from "@/lib/hooks/use-profile-read-here";

export function AdminGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data: profile, error, isFetching, isReadHere, refetch } = useProfileReadHere();
  const isStandard = profile?.appRole === "standard";
  const isReadByAnEarlierPage = isStandard && !isReadHere;
  const hasLostRole = isStandard && isReadHere && !error;

  useEffect(() => {
    if (isReadByAnEarlierPage) void refetch();
  }, [isReadByAnEarlierPage, refetch]);

  useEffect(() => {
    if (!hasLostRole) return;
    toast.error("You are no longer an Admin.");
    router.replace(DEFAULT_AUTHENTICATED_ROUTE);
  }, [hasLostRole, router]);

  if (!isStandard) return children;
  if (!error || isFetching) return null;
  return (
    <ErrorState
      title="Could not check your role"
      description={errorText(error)}
      onRetry={() => refetch()}
    />
  );
}
