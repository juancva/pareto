"use client";

import { useState, type FormEvent, type MouseEvent } from "react";
import { Loader2 } from "lucide-react";
import type { AdminUser } from "@repo/hooks";
import { AvatarUploader } from "@/components/admin/avatar-uploader";
import { useUserEditor } from "@/components/admin/use-user-editor";
import { FormAlert } from "@/components/form-alert";
import { TextField } from "@/components/text-field";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";

interface EditUserDialogProps {
  user: AdminUser | null;
  onClose: () => void;
}

type UserEditor = ReturnType<typeof useUserEditor>;

export function EditUserDialog({ user, onClose }: EditUserDialogProps) {
  return user && <UserEditorDialogs key={user.id} user={user} onClose={onClose} />;
}

function UserEditorDialogs({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const [isConfirmingEmail, setIsConfirmingEmail] = useState(false);
  const editor = useUserEditor(user, () => {
    toast.success("Changes saved.");
    onClose();
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (editor.isSaving) return;
    if (!editor.hasChanges) {
      toast.info("No changes to save.");
      return;
    }
    if (!editor.validate()) return;
    if (editor.emailChanged) setIsConfirmingEmail(true);
    else await editor.save();
  };

  const handleEmailConfirm = async (event: MouseEvent) => {
    event.preventDefault();
    await editor.save();
    setIsConfirmingEmail(false);
  };

  return (
    <>
      <Dialog
        open={!isConfirmingEmail}
        onOpenChange={(open) => {
          if (!open && !editor.isSaving && !isConfirmingEmail) onClose();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>{editor.savedEmail}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <UserFields user={user} editor={editor} />
            <FormAlert message={editor.submitError} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={editor.isSaving}>
                Cancel
              </Button>
              <Button type="submit" disabled={editor.isSaving} aria-busy={editor.isSaving}>
                {editor.isSaving ? <Saving /> : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmEmailDialog
        open={isConfirmingEmail}
        editor={editor}
        onCancel={() => setIsConfirmingEmail(false)}
        onConfirm={handleEmailConfirm}
      />
    </>
  );
}

function UserFields({ user, editor }: { user: AdminUser; editor: UserEditor }) {
  const { values, setValue, fieldErrors, avatar } = editor;

  return (
    <>
      <AvatarUploader
        currentAvatarUrl={user.avatarUrl}
        firstName={values.firstName || (user.firstName ?? "")}
        lastName={values.lastName || (user.lastName ?? "")}
        email={user.email}
        onFileStaged={avatar.stage}
        onAvatarRemoved={avatar.remove}
      />
      <TextField
        id="edit-first-name"
        label="First name"
        value={values.firstName}
        onChange={(firstName) => setValue({ firstName })}
        error={fieldErrors.firstName}
      />
      <TextField
        id="edit-last-name"
        label="Last name"
        value={values.lastName}
        onChange={(lastName) => setValue({ lastName })}
        error={fieldErrors.lastName}
      />
      <TextField
        id="edit-email"
        label="Email"
        type="email"
        value={values.email}
        onChange={(email) => setValue({ email })}
        hint="Sign-in email updates instantly. User isn't notified."
        error={fieldErrors.email}
      />
      <RoleField
        value={values.appRole}
        onChange={(appRole) => setValue({ appRole })}
        error={fieldErrors.appRole}
      />
    </>
  );
}

function RoleField({
  value,
  onChange,
  error,
}: {
  value: AdminUser["appRole"];
  onChange: (role: AdminUser["appRole"]) => void;
  error: string | undefined;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor="edit-role">Role</Label>
      <Select value={value} onValueChange={(role) => onChange(role as AdminUser["appRole"])}>
        <SelectTrigger
          id="edit-role"
          aria-required="true"
          aria-invalid={Boolean(error)}
          aria-describedby="edit-role-error"
          className="w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="admin">Admin</SelectItem>
          <SelectItem value="standard">Standard</SelectItem>
        </SelectContent>
      </Select>
      <p id="edit-role-error" aria-live="polite" className="text-destructive text-sm empty:hidden">
        {error ?? ""}
      </p>
    </div>
  );
}

function ConfirmEmailDialog({
  open,
  editor,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  editor: UserEditor;
  onCancel: () => void;
  onConfirm: (event: MouseEvent) => void;
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !editor.isSaving) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Change email address?</AlertDialogTitle>
          <AlertDialogDescription>
            Change email from{" "}
            <span className="text-foreground font-medium">{editor.savedEmail}</span> to{" "}
            <span className="text-foreground font-medium">{editor.values.email}</span>? This takes
            effect immediately. The user is not notified.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={editor.isSaving}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={editor.isSaving}
            aria-busy={editor.isSaving}
          >
            {editor.isSaving ? <Saving /> : "Change email"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Saving() {
  return (
    <>
      <Loader2 className="mr-2 size-4 animate-spin" />
      Saving...
    </>
  );
}
