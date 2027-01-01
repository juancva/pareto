"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOutIcon } from "lucide-react";
import type { MyWorkspace } from "@repo/hooks";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useRemoveMember } from "@/lib/hooks/use-manage-workspace";
import { PORTAL_ROUTES } from "@/lib/routes";

interface LeaveWorkspaceProps {
  workspace: MyWorkspace;
  viewerId: string;
}

const CONSEQUENCE = "You lose access immediately and cannot come back on your own.";

export function LeaveWorkspace({ workspace, viewerId }: LeaveWorkspaceProps) {
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const { name } = workspace;
  const departure = useRemoveMember(workspace.id, () => {
    toast.success(`You left ${name}`);
    router.replace(PORTAL_ROUTES.home);
  });

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-md border p-4">
      <div className="min-w-0">
        <h2 className="text-sm font-medium wrap-anywhere">Leave {name}</h2>
        <p className="text-muted-foreground text-sm">{CONSEQUENCE}</p>
      </div>
      <Button
        variant="outline"
        className="text-destructive"
        onClick={() => {
          departure.reset();
          setIsAsking(true);
        }}
      >
        <LogOutIcon aria-hidden="true" />
        Leave workspace
      </Button>
      {isAsking && (
        <ConfirmDialog
          title={`Leave ${name}`}
          verb="Leave"
          change={departure}
          onConfirm={() => departure.mutate(viewerId)}
          onClose={() => setIsAsking(false)}
        >
          {CONSEQUENCE}
        </ConfirmDialog>
      )}
    </section>
  );
}
