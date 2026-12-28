"use client";

import type { AdminUser } from "@repo/hooks";
import { ConfirmEmailDialog } from "@/components/admin/edit-user/confirm-email-dialog";
import { EditUserFields } from "@/components/admin/edit-user/edit-user-fields";
import { SavingLabel } from "@/components/admin/edit-user/saving-label";
import { useEditUserForm } from "@/components/admin/edit-user/use-edit-user-form";
import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";

interface EditUserDialogProps {
  user: AdminUser | null;
  currentUserId: string;
  onClose: () => void;
}

export function EditUserDialog({ user, currentUserId, onClose }: EditUserDialogProps) {
  if (!user) return null;
  return (
    <OpenEditUserDialog
      key={user.id}
      user={user}
      isSelf={user.id === currentUserId}
      onClose={onClose}
    />
  );
}

interface OpenEditUserDialogProps {
  user: AdminUser;
  isSelf: boolean;
  onClose: () => void;
}

function OpenEditUserDialog({ user, isSelf, onClose }: OpenEditUserDialogProps) {
  const { form, focusRefusedEmail, avatar, submit, isSaving, ...email } = useEditUserForm(
    user,
    onClose,
  );
  const isConfirmingEmail = email.awaitingEmailConfirm !== null;

  return (
    <>
      <Dialog
        open={!isConfirmingEmail}
        onOpenChange={(open) => {
          if (!open && !isSaving && !isConfirmingEmail) onClose();
        }}
      >
        <DialogContent className="sm:max-w-lg" onOpenAutoFocus={focusRefusedEmail}>
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>{user.email}</DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
              <fieldset disabled={isSaving} className="flex min-w-0 flex-col gap-4">
                <EditUserFields user={user} isSelf={isSelf} avatar={avatar} />
              </fieldset>
              <FormAlert message={form.formState.errors.root?.message} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving} aria-busy={isSaving}>
                  {isSaving ? <SavingLabel /> : "Save changes"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <ConfirmEmailDialog
        open={isConfirmingEmail}
        currentEmail={user.email}
        newEmail={email.awaitingEmailConfirm?.email ?? ""}
        isSaving={isSaving}
        onConfirm={email.confirmEmailChange}
        onCancel={email.cancelEmailChange}
      />
    </>
  );
}
