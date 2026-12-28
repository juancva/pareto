"use client";

import { useState } from "react";
import { errorText, toAppError } from "@repo/db/errors";
import type { MyOrganization, OrganizationMember } from "@repo/hooks";
import type { OrgRole } from "@repo/types/auth";

import { ConflictDialog } from "@/components/admin/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { RolePicker } from "@/components/organizations/role-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/sonner";
import { useChangeMemberRole } from "@/lib/hooks/use-manage-organization";
import { rolesManagedBy } from "@/lib/organizations/org-roles";

interface ChangeRoleDialogProps {
  organization: MyOrganization;
  member: OrganizationMember;
  onClose: () => void;
}

export function ChangeRoleDialog({ organization, member, onClose }: ChangeRoleDialogProps) {
  const [draft, setDraft] = useState<{ orgRole: OrgRole; expectedRole: OrgRole } | null>(null);
  const [isConflictOpen, setIsConflictOpen] = useState(false);
  const orgRole = draft?.orgRole ?? member.orgRole;
  const { mutate, isPending, error } = useChangeMemberRole(organization.id, () => {
    toast.success("Role changed");
    onClose();
  });
  const isConflict = error !== null && toAppError(error).code === "conflict";

  const save = () => {
    if (!draft) return;
    mutate(
      { userId: member.id, ...draft },
      {
        onError: (failure) => {
          if (toAppError(failure).code === "conflict") setIsConflictOpen(true);
        },
      },
    );
  };

  return (
    <>
      <Dialog
        open={!isConflictOpen}
        onOpenChange={(next) => {
          if (!next && !isPending) onClose();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change role</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              Role of <span className="text-foreground font-medium">{member.email}</span> in{" "}
              {organization.name}.
            </DialogDescription>
          </DialogHeader>
          <RolePicker
            roles={rolesManagedBy(organization.orgRole)}
            value={orgRole}
            onChange={(next) =>
              setDraft({ orgRole: next, expectedRole: draft?.expectedRole ?? member.orgRole })
            }
            disabled={isPending}
          />
          <FormAlert message={isConflict ? null : error && errorText(error)} />
          <DialogFooter>
            <Button variant="outline" className="min-h-11" disabled={isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              className="min-h-11"
              disabled={isPending || orgRole === member.orgRole}
              onClick={save}
            >
              {isPending ? "Saving..." : "Save role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConflictDialog
        title={`Someone else changed the role of ${member.email}`}
        open={isConflictOpen}
        onOpenChange={setIsConflictOpen}
        onLoadLatest={() => setDraft(null)}
      />
    </>
  );
}
