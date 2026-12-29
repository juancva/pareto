"use client";

import { useId } from "react";
import type { Control } from "react-hook-form";
import type { MyOrganization } from "@repo/hooks";
import type { OrgRole } from "@repo/types/auth";
import { invitePersonSchema, type InvitePersonValues } from "@repo/validators";

import { AuthFormError } from "@/components/auth/auth-form-error";
import { EmailField } from "@/components/auth/email-field";
import { RolePicker } from "@/components/organizations/role-picker";
import { SubmitForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form";
import { toast } from "@/components/ui/sonner";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { useSendInvitation } from "@/lib/hooks/use-manage-organization";
import { rolesManagedBy } from "@/lib/organizations/org-roles";

const ABOUT_THE_ADDRESS = {
  invalid_input: "email",
  already_member: "email",
  too_many_to_address: "email",
} as const;

interface InviteDialogProps {
  organization: MyOrganization;
  onClose: () => void;
}

export function InviteDialog({ organization, onClose }: InviteDialogProps) {
  const invitation = useSendInvitation(organization, ({ email }) => {
    toast.success(`Invitation sent to ${email}`);
    onClose();
  });
  const { form, isSubmitting, submit } = useSubmitForm<InvitePersonValues>({
    schema: invitePersonSchema,
    defaultValues: { email: "", orgRole: "member" },
    fieldOf: ABOUT_THE_ADDRESS,
    onSubmit: async (values) => {
      await invitation.mutateAsync(values);
    },
  });

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !isSubmitting) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a person</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            They get an email with a link to join {organization.name}. It expires in 7 days.
          </DialogDescription>
        </DialogHeader>
        <SubmitForm form={form} submit={submit} className="flex flex-col gap-4">
          <EmailField
            control={form.control}
            name="email"
            autoComplete="off"
            readOnly={isSubmitting}
            className="min-h-11"
          />
          <RoleField
            control={form.control}
            roles={rolesManagedBy(organization.orgRole)}
            disabled={isSubmitting}
          />
          <AuthFormError form={form} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" className="min-h-11" disabled={isSubmitting}>
              {isSubmitting ? "Sending..." : "Send invitation"}
            </Button>
          </DialogFooter>
        </SubmitForm>
      </DialogContent>
    </Dialog>
  );
}

interface RoleFieldProps {
  control: Control<InvitePersonValues>;
  roles: readonly OrgRole[];
  disabled: boolean;
}

function RoleField({ control, roles, disabled }: RoleFieldProps) {
  const titleId = useId();
  return (
    <FormField
      control={control}
      name="orgRole"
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
