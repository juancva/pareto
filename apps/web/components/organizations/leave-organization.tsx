"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOutIcon } from "lucide-react";
import type { MyOrganization } from "@repo/hooks";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useRemoveMember } from "@/lib/hooks/use-manage-organization";
import { PORTAL_ROUTES } from "@/lib/routes";

interface LeaveOrganizationProps {
  organization: MyOrganization;
  viewerId: string;
}

const CONSEQUENCE = "You lose access immediately and cannot come back on your own.";

export function LeaveOrganization({ organization, viewerId }: LeaveOrganizationProps) {
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const departure = useRemoveMember(organization.id);
  const { name } = organization;

  const leave = async () => {
    const hasLeft = await departure.mutateAsync(viewerId).then(
      () => true,
      () => false,
    );
    if (!hasLeft) return;
    toast.success(`You left ${name}`);
    router.replace(PORTAL_ROUTES.home);
  };

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-md border p-4">
      <div className="min-w-0">
        <h2 className="text-sm font-medium wrap-anywhere">Leave {name}</h2>
        <p className="text-muted-foreground text-sm">{CONSEQUENCE}</p>
      </div>
      <Button
        variant="outline"
        className="text-destructive min-h-11"
        onClick={() => {
          departure.reset();
          setIsAsking(true);
        }}
      >
        <LogOutIcon aria-hidden="true" />
        Leave organization
      </Button>
      {isAsking && (
        <ConfirmDialog
          title={`Leave ${name}`}
          verb="Leave"
          change={departure}
          onConfirm={() => void leave()}
          onClose={() => setIsAsking(false)}
        >
          {CONSEQUENCE}
        </ConfirmDialog>
      )}
    </section>
  );
}
