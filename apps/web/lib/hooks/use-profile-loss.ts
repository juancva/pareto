"use client";

import { useEffect, useState } from "react";
import { useProfile, type Profile } from "@repo/hooks";

export function useProfileLoss(isLoss: (profile: Profile | null) => boolean) {
  const { data, error, dataUpdatedAt, errorUpdatedAt, isFetching, isPaused, refetch } =
    useProfile();
  const [atMount] = useState({ dataUpdatedAt, errorUpdatedAt });

  const seemsLost = data !== undefined && isLoss(data);
  const isLost = seemsLost && dataUpdatedAt !== atMount.dataUpdatedAt;
  const isReadByAnEarlierPage = seemsLost && !isLost;
  useEffect(() => {
    if (isReadByAnEarlierPage) void refetch({ cancelRefetch: false });
  }, [isReadByAnEarlierPage, refetch]);

  const errorReadHere = errorUpdatedAt === atMount.errorUpdatedAt ? null : error;
  return { profile: data, seemsLost, isLost, error: errorReadHere, isFetching, isPaused, refetch };
}
