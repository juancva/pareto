"use client";

import type { AdminUser } from "@repo/hooks";
import { AvatarUploader } from "@/components/admin/avatar-uploader";
import { ConfirmEmailDialog } from "@/components/admin/edit-user/confirm-email-dialog";
import { RoleField, TextField } from "@/components/admin/edit-user/form-field";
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

interface EditUserDialogProps {
  user: AdminUser | null;
  onClose: () => void;
}

export function EditUserDialog({ user, onClose }: EditUserDialogProps) {
  return user && <OpenEditUserDialog key={user.id} user={user} onClose={onClose} />;
}

type EditUserForm = ReturnType<typeof useEditUserForm>;

function EditUserFields({ user, form }: { user: AdminUser; form: EditUserForm }) {
  const { values, setField, setAvatar, fieldErrors } = form;
  return (
    <>
      <AvatarUploader
        currentAvatarUrl={user.avatarUrl}
        firstName={values.firstName || (user.firstName ?? "")}
        lastName={values.lastName || (user.lastName ?? "")}
        email={user.email}
        onFileStaged={(file) => setAvatar({ kind: "upload", file })}
        onAvatarRemoved={() => setAvatar({ kind: "remove" })}
      />
      <TextField
        id="edit-first-name"
        label="First name"
        value={values.firstName}
        error={fieldErrors.firstName}
        onChange={(value) => setField("firstName", value)}
      />
      <TextField
        id="edit-last-name"
        label="Last name"
        value={values.lastName}
        error={fieldErrors.lastName}
        onChange={(value) => setField("lastName", value)}
      />
      <TextField
        id="edit-email"
        label="Email"
        type="email"
        hint="Sign-in email updates instantly. User isn't notified."
        value={values.email}
        error={fieldErrors.email}
        onChange={(value) => setField("email", value)}
      />
      <RoleField
        value={values.appRole}
        error={fieldErrors.appRole}
        onChange={(value) => setField("appRole", value)}
      />
    </>
  );
}

function SubmitError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      className="border-destructive/30 bg-destructive/5 mt-4 rounded-md border px-3 py-2"
    >
      <p className="text-destructive text-sm">{message}</p>
    </div>
  );
}

function OpenEditUserDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const form = useEditUserForm(user, onClose);
  const { isSaving, isConfirmingEmail, submitError } = form;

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

          <form onSubmit={form.submit} className="flex flex-col gap-4" noValidate>
            <EditUserFields user={user} form={form} />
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
        </DialogContent>
      </Dialog>

      <ConfirmEmailDialog
        open={isConfirmingEmail}
        currentEmail={user.email}
        newEmail={form.values.email}
        isSaving={isSaving}
        onConfirm={form.save}
        onCancel={form.cancelEmailChange}
      />
    </>
  );
}
