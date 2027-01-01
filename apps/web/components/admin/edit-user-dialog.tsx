"use client";

import { useState } from "react";
import type { AdminUser } from "@repo/hooks";
import { EditUserFields } from "@/components/admin/edit-user/edit-user-fields";
import { UserFacts } from "@/components/admin/edit-user/user-facts";
import { useEditUserForm } from "@/components/admin/edit-user/use-edit-user-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ConflictDialog } from "@/components/conflict-dialog";
import { FormDialog } from "@/components/form-dialog";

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
  const {
    form,
    focusRefusedEmail,
    avatar,
    submit,
    isSaving,
    canSubmit,
    theirVersion,
    keepEditing,
    ...email
  } = useEditUserForm(user, onClose);
  const isAnotherDialogOpen = email.awaitingEmailConfirm !== null || theirVersion !== undefined;

  return (
    <>
      <FormDialog
        open={!isAnotherDialogOpen}
        title="Edit user"
        description={user.email}
        form={form}
        submit={submit}
        isSubmitting={isSaving}
        canSubmit={canSubmit}
        submitLabel="Save changes"
        submittingLabel="Saving..."
        onClose={onClose}
        className="sm:max-w-lg"
        onOpenAutoFocus={focusRefusedEmail}
      >
        <fieldset disabled={isSaving} className="flex min-w-0 flex-col gap-4">
          <EditUserFields user={user} isSelf={isSelf} avatar={avatar} />
        </fieldset>
        <UserFacts user={user} />
      </FormDialog>

      {email.awaitingEmailConfirm && (
        <ConfirmDialog
          title="Change email address?"
          verb="Change email"
          change={{ isPending: isSaving, error: null }}
          onConfirm={email.confirmEmailChange}
          onClose={email.cancelEmailChange}
        >
          Change email from <span className="text-foreground font-medium">{user.email}</span> to{" "}
          <span className="text-foreground font-medium">{email.awaitingEmailConfirm.email}</span>?
          This takes effect immediately, logs the user out and removes their password and linked
          social login. They set a new password with &quot;Forgot your password?&quot; and the new
          email. The user is not notified.
        </ConfirmDialog>
      )}
      <ConflictDialog
        title="Another admin changed this user"
        open={theirVersion !== undefined}
        onOpenChange={keepEditing}
        onLoadLatest={() => theirVersion && onLoadLatest(theirVersion)}
      />
    </>
  );
}
