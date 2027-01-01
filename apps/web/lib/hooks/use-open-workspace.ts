"use client";

import { usePathname } from "next/navigation";
import { useMyWorkspaces } from "@repo/hooks";

import { isUnderPortal, openWorkspace } from "@/lib/routes";

export function useOpenWorkspace() {
  const pathname = usePathname() ?? "";
  const isOnPortal = isUnderPortal(pathname);
  const { data, isLoading } = useMyWorkspaces({ enabled: isOnPortal });
  const workspaces = isOnPortal && data ? data : [];
  const open = openWorkspace(pathname);

  return {
    workspaces,
    isLoading,
    current: workspaces.find(({ publicId }) => publicId === open?.publicId),
  };
}
