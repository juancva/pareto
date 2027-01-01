"use client";

import { useId } from "react";
import type { Control } from "react-hook-form";
import type { MyWorkspace } from "@repo/hooks";
import type { WorkspaceRole } from "@repo/types/auth";
import { invitePersonSchema, type InvitePersonValues } from "@repo/validators";

import { EMAIL_ERRORS, EmailField } from "@/components/auth/email-field";
import { FormDialog } from "@/components/form-dialog";
import { RolePicker } from "@/components/workspaces/role-picker";
import { FormField } from "@/components/ui/form";
import { toast } from "@/components/ui/sonner";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { useSendInvitation } from "@/lib/hooks/use-manage-workspace";
import { rolesManagedBy } from "@/lib/workspaces/workspace-roles";

const ABOUT_THE_ADDRESS = {
  ...EMAIL_ERRORS,
  already_member: "email",
  too_many_to_address: "email",
} as const;

interface InviteDialogProps {
  workspace: MyWorkspace;
  onClose: () => void;
}

export function InviteDialog({ workspace, onClose }: InviteDialogProps) {
  const invitation = useSendInvitation(workspace, ({ email }) => {
    toast.success(`Invitation sent to ${email}`);
    onClose();
  });
  const submission = useSubmitForm<InvitePersonValues>({
    schema: invitePersonSchema,
    defaultValues: { email: "", workspaceRole: "member" },
    fieldOf: ABOUT_THE_ADDRESS,
    onSubmit: async (values) => {
      await invitation.mutateAsync(values);
    },
  });

  const { form, isSubmitting } = submission;

  return (
    <FormDialog
      {...submission}
      title="Invite a person"
      description={`They get an email with a link to join ${workspace.name}. It expires in 7 days.`}
      submitLabel="Send invitation"
      submittingLabel="Sending..."
      onClose={onClose}
    >
      <EmailField control={form.control} name="email" autoComplete="off" readOnly={isSubmitting} />
      <RoleField
        control={form.control}
        roles={rolesManagedBy(workspace.workspaceRole)}
        disabled={isSubmitting}
      />
    </FormDialog>
  );
}

interface RoleFieldProps {
  control: Control<InvitePersonValues>;
  roles: readonly WorkspaceRole[];
  disabled: boolean;
}

function RoleField({ control, roles, disabled }: RoleFieldProps) {
  const titleId = useId();
  return (
    <FormField
      control={control}
      name="workspaceRole"
      render={({ field }) => (
        <div className="flex flex-col gap-2">
          <span id={titleId} className="text-sm leading-none font-medium">
            Role
          </span>
          <RolePicker
            roles={roles}
            value={field.value}
            onChange={field.onChange}
            disabled={disabled}
            aria-labelledby={titleId}
          />
        </div>
      )}
    />
  );
}
