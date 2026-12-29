"use client";

import { useId } from "react";
import { useForm, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { errorText, toAppError, type AppErrorCode } from "@repo/db/errors";
import type { MyOrganization } from "@repo/hooks";
import type { OrgRole } from "@repo/types/auth";
import { invitePersonSchema, type InvitePersonValues } from "@repo/validators";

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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useSendInvitation } from "@/lib/hooks/use-manage-organization";
import { keepFocusOnPress } from "@/lib/keep-focus-on-press";
import { rolesManagedBy } from "@/lib/organizations/org-roles";

const ABOUT_THE_ADDRESS: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "invalid_input",
  "already_member",
  "too_many_to_address",
]);

interface InviteDialogProps {
  organization: MyOrganization;
  onClose: () => void;
}

export function InviteDialog({ organization, onClose }: InviteDialogProps) {
  const invitation = useSendInvitation(organization, ({ email }) => {
    toast.success(`Invitation sent to ${email}`);
    onClose();
  });
  const form = useForm<InvitePersonValues>({
    resolver: zodResolver(invitePersonSchema),
    mode: "onTouched",
    defaultValues: { email: "", orgRole: "member" },
  });
  const { isSubmitting, errors } = form.formState;

  const send = async (values: InvitePersonValues) => {
    try {
      await invitation.mutateAsync(values);
    } catch (error: unknown) {
      const field = ABOUT_THE_ADDRESS.has(toAppError(error).code) ? "email" : "root";
      form.setError(field, { message: errorText(error) }, { shouldFocus: true });
    }
  };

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
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(send)}
            onMouseDown={keepFocusOnPress}
            className="flex flex-col gap-4"
            noValidate
          >
            <EmailField control={form.control} readOnly={isSubmitting} />
            <RoleField
              control={form.control}
              roles={rolesManagedBy(organization.orgRole)}
              disabled={isSubmitting}
            />
            <FormAlert message={errors.root?.message} />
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
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

interface EmailFieldProps {
  control: Control<InvitePersonValues>;
  readOnly: boolean;
}

function EmailField({ control, readOnly }: EmailFieldProps) {
  return (
    <FormField
      control={control}
      name="email"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Email</FormLabel>
          <FormControl>
            <Input
              type="email"
              autoComplete="off"
              aria-required="true"
              readOnly={readOnly}
              className="min-h-11"
              {...field}
            />
          </FormControl>
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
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
