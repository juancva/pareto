"use client";

import { useState } from "react";
import type { AdminUser } from "@repo/hooks";
import { ConfirmEmailDialog } from "@/components/admin/edit-user/confirm-email-dialog";
import { EditUserFields } from "@/components/admin/edit-user/edit-user-fields";
import { PendingLabel } from "@/components/admin/pending-label";
import { useEditUserForm } from "@/components/admin/edit-user/use-edit-user-form";
import { ConflictDialog } from "@/components/conflict-dialog";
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
import { keepFocusOnPress } from "@/lib/keep-focus-on-press";

interface EditUserDialogProps {
  user: AdminUser;
  currentUserId: string;
  onClose: () => void;
}

export function EditUserDialog({ user, currentUserId, onClose }: EditUserDialogProps) {
  const [loaded, setLoaded] = useState<AdminUser>();
  const isLoadedNewer = loaded !== undefined && loaded.updatedAt > user.updatedAt;
  return (
    <EditUserForm
      key={loaded?.updatedAt}
      user={isLoadedNewer ? loaded : user}
      isSelf={user.id === currentUserId}
      onClose={onClose}
      onLoadLatest={setLoaded}
    />
  );
}

interface EditUserFormProps {
  user: AdminUser;
  isSelf: boolean;
  onClose: () => void;
  onLoadLatest: (latest: AdminUser) => void;
}

function EditUserForm({ user, isSelf, onClose, onLoadLatest }: EditUserFormProps) {
  const { form, focusRefusedEmail, avatar, submit, isSaving, theirVersion, keepEditing, ...email } =
    useEditUserForm(user, onClose);
  const isConfirmingEmail = email.awaitingEmailConfirm !== null;
  const isAnotherDialogOpen = isConfirmingEmail || theirVersion !== undefined;

  return (
    <>
      <Dialog
        open={!isAnotherDialogOpen}
        onOpenChange={(open) => {
          if (!open && !isSaving && !isAnotherDialogOpen) onClose();
        }}
      >
        <DialogContent className="sm:max-w-lg" onOpenAutoFocus={focusRefusedEmail}>
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>{user.email}</DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form
              onSubmit={submit}
              onMouseDown={keepFocusOnPress}
              className="flex flex-col gap-4"
              noValidate
            >
              <fieldset disabled={isSaving} className="flex min-w-0 flex-col gap-4">
                <EditUserFields user={user} isSelf={isSelf} avatar={avatar} />
              </fieldset>
              <FormAlert message={form.formState.errors.root?.message} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving} aria-busy={isSaving}>
                  {isSaving ? <PendingLabel label="Saving..." /> : "Save changes"}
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
      <ConflictDialog
        title="Another admin changed this user"
        open={theirVersion !== undefined}
        onOpenChange={keepEditing}
        onLoadLatest={() => theirVersion && onLoadLatest(theirVersion)}
      />
    </>
  );
}
