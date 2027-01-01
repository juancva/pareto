"use client";

import { useState } from "react";
import { useProfile } from "@repo/hooks";

export function useProfileReadHere() {
  const { data, error, isFetching, refetch, dataUpdatedAt, errorUpdatedAt } = useProfile();
  const readAt = Math.max(dataUpdatedAt, errorUpdatedAt);
  const [readAtMount] = useState(readAt);
  return { data, error, isFetching, refetch, isReadHere: readAt !== readAtMount };
}
