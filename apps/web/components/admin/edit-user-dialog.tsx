"use client";

import type { AdminUser } from "@repo/hooks";
import { ConfirmEmailDialog } from "@/components/admin/edit-user/confirm-email-dialog";
import { EditUserFields } from "@/components/admin/edit-user/edit-user-fields";
import { SavingLabel } from "@/components/admin/edit-user/saving-label";
import { useEditUserForm } from "@/components/admin/edit-user/use-edit-user-form";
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
  onClose: () => void;
}

export function EditUserDialog({ user, onClose }: EditUserDialogProps) {
  return user && <OpenEditUserDialog key={user.id} user={user} onClose={onClose} />;
}

function SubmitError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      className="border-destructive/30 bg-destructive/5 rounded-md border px-3 py-2"
    >
      <p className="text-destructive text-sm">{message}</p>
    </div>
  );
}

function OpenEditUserDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const { form, setAvatar, submit, isSaving, ...email } = useEditUserForm(user, onClose);
  const isConfirmingEmail = email.awaitingEmailConfirm !== null;
  const submitError = form.formState.errors.root?.message;

  return (
    <>
      <Dialog
        open={!isConfirmingEmail}
        onOpenChange={(open) => {
          if (!open && !isSaving && !isConfirmingEmail) onClose();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>{user.email}</DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
              <EditUserFields user={user} onAvatarChange={setAvatar} />
              {submitError && <SubmitError message={submitError} />}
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
