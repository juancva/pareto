"use client";

import type { ReactNode } from "react";
import { ERROR_TEXT } from "@repo/db/errors";
import { useProfile, type Profile } from "@repo/hooks";

import { ErrorState } from "@/components/error-state";
import { LoadedContent } from "@/components/loaded-content";
import { useIsHydrated } from "@/lib/hooks/use-is-hydrated";

interface LoadedProfileProps {
  skeleton: ReactNode;
  children: (profile: Profile) => ReactNode;
}

export function LoadedProfile({ skeleton, children }: LoadedProfileProps) {
  const query = useProfile();
  const isHydrated = useIsHydrated();
  if (!isHydrated || query.isPending) return skeleton;

  return (
    <LoadedContent name="your profile" query={query}>
      {query.data ? (
        children(query.data)
      ) : (
        <ErrorState
          title="Could not load your profile"
          description={ERROR_TEXT.not_found}
          onRetry={() => void query.refetch()}
        />
      )}
    </LoadedContent>
  );
}
