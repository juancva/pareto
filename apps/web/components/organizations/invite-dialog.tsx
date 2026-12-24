"use client";

import { useForm, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { errorText, toAppError, type AppErrorCode } from "@repo/db/errors";
import type { MyOrganization } from "@repo/hooks";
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
  const invitation = useSendInvitation(organization.id, ({ email }) => {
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
            They get an email with a link to join {organization.name}. It works for 7 days.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(send)}
            onMouseDown={keepFocusOnPress}
            className="flex flex-col gap-4"
            noValidate
          >
            <EmailField control={form.control} />
            <FormField
              control={form.control}
              name="orgRole"
              render={({ field }) => (
                <RolePicker
                  roles={rolesManagedBy(organization.orgRole)}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={isSubmitting}
                />
              )}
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

function EmailField({ control }: { control: Control<InvitePersonValues> }) {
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
