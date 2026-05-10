"use client";

import { useState, useEffect } from "react";
import { toast } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AvatarUploader } from "@/components/admin/avatar-uploader";
import {
  useAdminUpdateProfile,
  useAdminUpdateEmail,
  useUpdateUserRole,
} from "@/lib/hooks/use-admin-update-user";
import { adminEditUserSchema } from "@pareto/validators";
import type { AdminUser } from "@pareto/hooks";

interface EditUserDialogProps {
  user: AdminUser | null;
  onClose: () => void;
}

/**
 * Admin modal for editing a user's profile, role, and email.
 * Serial mutation order on submit: profile -> role -> email.
 */
export function EditUserDialog({ user, onClose }: EditUserDialogProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [appRole, setAppRole] = useState<"admin" | "standard">("standard");
  // Display URL for avatar (signed URL after upload, or null for removed/no avatar)
  const [avatarDisplayUrl, setAvatarDisplayUrl] = useState<string | null>(null);
  // Whether avatar was changed: null=removed, string=new signed URL, undefined=unchanged
  const [avatarChanged, setAvatarChanged] = useState<boolean>(false);
  // Track whether the avatar was cleared (null) vs. uploaded (truthy)
  const [avatarCleared, setAvatarCleared] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"firstName" | "lastName" | "email" | "appRole", string>>>({});
  const [showEmailConfirm, setShowEmailConfirm] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const updateProfile = useAdminUpdateProfile();
  const updateEmail = useAdminUpdateEmail();
  const updateRole = useUpdateUserRole();

  const isPending = updateProfile.isPending || updateEmail.isPending || updateRole.isPending;

  // Sync form to user when dialog opens
  useEffect(() => {
    if (user) {
      setFirstName(user.firstName ?? "");
      setLastName(user.lastName ?? "");
      setEmail(user.email);
      setAppRole(user.appRole);
      setAvatarDisplayUrl(user.avatarUrl);
      setAvatarChanged(false);
      setAvatarCleared(false);
      setFieldErrors({});
      setSubmitError(null);
    }
  }, [user]);

  if (!user) return null;

  const handleAvatarChange = (newUrl: string | null) => {
    setAvatarDisplayUrl(newUrl);
    setAvatarChanged(true);
    setAvatarCleared(newUrl === null);
  };

  const validate = () => {
    const result = adminEditUserSchema.safeParse({ firstName, lastName, email, appRole });
    if (!result.success) {
      const errors: typeof fieldErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0] as keyof typeof errors;
        if (!errors[field]) errors[field] = issue.message;
      }
      setFieldErrors(errors);
      return false;
    }
    setFieldErrors({});
    return true;
  };

  const hasChanges = () => {
    return (
      firstName !== (user.firstName ?? "") ||
      lastName !== (user.lastName ?? "") ||
      email !== user.email ||
      appRole !== user.appRole ||
      avatarChanged
    );
  };

  const executeSubmit = async (includeEmail: boolean) => {
    setSubmitError(null);

    const profileChanged =
      firstName !== (user.firstName ?? "") ||
      lastName !== (user.lastName ?? "") ||
      avatarChanged;
    const roleChanged = appRole !== user.appRole;
    const emailChanged = includeEmail && email !== user.email;

    try {
      if (profileChanged) {
        await updateProfile.mutateAsync({
          userId: user.id,
          firstName,
          lastName,
          avatarUrl: avatarCleared ? undefined : avatarChanged ? `${user.id}/avatar.webp` : undefined,
          clearAvatar: avatarCleared,
        });
        toast.success("Profile updated.");
      }

      if (roleChanged) {
        await updateRole.mutateAsync({ userId: user.id, newRole: appRole });
        toast.success(`Role changed to ${appRole}.`);
      }

      if (emailChanged) {
        await updateEmail.mutateAsync({ userId: user.id, newEmail: email });
        toast.success("Email change initiated. User will receive a confirmation email.");
      }

      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      setSubmitError(message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending || isUploading) return;

    if (!hasChanges()) {
      toast.info("No changes to save.");
      return;
    }

    if (!validate()) return;

    if (email !== user.email) {
      setShowEmailConfirm(true);
      return;
    }

    await executeSubmit(false);
  };

  const handleEmailConfirm = async () => {
    setShowEmailConfirm(false);
    await executeSubmit(true);
  };

  const handleEmailSkip = async () => {
    setShowEmailConfirm(false);
    await executeSubmit(false);
  };

  return (
    <>
      <Dialog
        open={user !== null}
        onOpenChange={(open) => {
          if (!open && !isPending) onClose();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>{user.email}</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <AvatarUploader
              userId={user.id}
              currentAvatarUrl={avatarDisplayUrl}
              firstName={firstName || (user.firstName ?? "")}
              lastName={lastName || (user.lastName ?? "")}
              email={user.email}
              onAvatarChange={handleAvatarChange}
              onUploadStateChange={setIsUploading}
            />

            <div className="grid gap-2">
              <Label htmlFor="edit-first-name">First name</Label>
              <Input
                id="edit-first-name"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                autoComplete="off"
                aria-describedby={fieldErrors.firstName ? "edit-first-name-error" : undefined}
              />
              {fieldErrors.firstName && (
                <p id="edit-first-name-error" role="alert" className="text-destructive text-sm">
                  {fieldErrors.firstName}
                </p>
              )}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-last-name">Last name</Label>
              <Input
                id="edit-last-name"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                autoComplete="off"
                aria-describedby={fieldErrors.lastName ? "edit-last-name-error" : undefined}
              />
              {fieldErrors.lastName && (
                <p id="edit-last-name-error" role="alert" className="text-destructive text-sm">
                  {fieldErrors.lastName}
                </p>
              )}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-role">Role</Label>
              <Select
                value={appRole}
                onValueChange={(v) => setAppRole(v as "admin" | "standard")}
              >
                <SelectTrigger id="edit-role" aria-describedby={fieldErrors.appRole ? "edit-role-error" : undefined}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="standard">Standard</SelectItem>
                </SelectContent>
              </Select>
              {fieldErrors.appRole && (
                <p id="edit-role-error" role="alert" className="text-destructive text-sm">
                  {fieldErrors.appRole}
                </p>
              )}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-email">Email</Label>
              <Input
                id="edit-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="off"
                aria-describedby={fieldErrors.email ? "edit-email-error" : "edit-email-hint"}
              />
              <p id="edit-email-hint" className="text-muted-foreground text-xs">
                Changes take effect immediately after user confirms.
              </p>
              {fieldErrors.email && (
                <p id="edit-email-error" role="alert" className="text-destructive text-sm">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {submitError && (
              <p role="alert" className="text-destructive text-sm">
                {submitError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending || isUploading}>
                {isPending ? "Saving..." : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Email change confirmation */}
      <AlertDialog open={showEmailConfirm} onOpenChange={setShowEmailConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change email address?</AlertDialogTitle>
            <AlertDialogDescription>
              Change email from <strong>{user.email}</strong> to <strong>{email}</strong>? The user
              will receive a confirmation email. This takes effect immediately after confirmation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleEmailSkip}>
              Skip email change
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleEmailConfirm}>
              Yes, change email
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
