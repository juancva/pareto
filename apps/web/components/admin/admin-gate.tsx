"use client";

import { type ReactNode, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useProfile } from "@repo/hooks";

import { toast } from "@/components/ui/sonner";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

export function AdminGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data: profile, isError, refetch: readLatestProfile } = useProfile();
  const looksDemoted = profile?.appRole === "standard";

  useEffect(() => {
    if (!looksDemoted) return;
    let isWaiting = true;
    void readLatestProfile().then(({ data: latest, isSuccess }) => {
      if (!isWaiting || !isSuccess || latest?.appRole !== "standard") return;
      toast.error("You are no longer an Admin.");
      router.replace(DEFAULT_AUTHENTICATED_ROUTE);
    });
    return () => {
      isWaiting = false;
    };
  }, [looksDemoted, isError, readLatestProfile, router]);

  return looksDemoted ? null : children;
}
