"use client";

import { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";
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
import { useAdminUpdateProfile, useAdminUpdateEmail } from "@/lib/hooks/use-admin-update-user";
import { useUpdateUserRole } from "@/lib/hooks/use-admin-users";
import { getUploadErrorMessage, uploadAvatar } from "@repo/storage";
import { reportError } from "@/lib/observability";
import { adminEditUserSchema } from "@repo/validators";
import type { AdminUser } from "@repo/hooks";

interface EditUserDialogProps {
  user: AdminUser | null;
  onClose: () => void;
}

/**
 * Admin modal for editing a user's profile, role, and email.
 *
 * On submit, the three independent mutations (profile, role, email) run in
 * parallel via Promise.all. They write to different columns/rows and do not
 * depend on each other's results. Failure semantics use Promise.allSettled
 * under the hood (we Promise.all then inspect): a partial failure rolls up
 * into submitError without rolling back successful writes (no cross-layer
 * transaction is available).
 *
 * Avatar bytes are NOT uploaded on file select — they are staged in
 * `stagedAvatarFile` and uploaded atomically in `executeSubmit` before the
 * profile mutation (ADR-0120 / form-patterns §"Field persistence model").
 * AvatarUploader manages its own client-side preview via URL.createObjectURL.
 */
export function EditUserDialog({ user, onClose }: EditUserDialogProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [appRole, setAppRole] = useState<"admin" | "standard">("standard");
  /** Staged File object (bytes not yet uploaded). Null when no new file selected. */
  const [stagedAvatarFile, setStagedAvatarFile] = useState<File | null>(null);
  /** True when the avatar was touched this session (staged file or remove). */
  const [avatarChanged, setAvatarChanged] = useState(false);
  /** True when the avatar was removed. False when a file is staged or unchanged. */
  const [avatarCleared, setAvatarCleared] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"firstName" | "lastName" | "email" | "appRole", string>>
  >({});
  const [showEmailConfirm, setShowEmailConfirm] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // isUploadingAvatar: true during the uploadAvatar call. Closes the double-submit
  // window that exists because mutation isPending flags are false during the upload.
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const updateProfile = useAdminUpdateProfile();
  const updateEmail = useAdminUpdateEmail();
  const updateRole = useUpdateUserRole();

  const isPending = updateProfile.isPending || updateEmail.isPending || updateRole.isPending;
  const isBusy = isPending || isUploadingAvatar;

  // Sync form to user when dialog opens or target changes.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- reset form state on user change */
    setStagedAvatarFile(null);
    setAvatarChanged(false);
    setAvatarCleared(false);
    setFieldErrors({});
    setSubmitError(null);
    setIsUploadingAvatar(false);
    if (user) {
      setFirstName(user.firstName ?? "");
      setLastName(user.lastName ?? "");
      setEmail(user.email);
      setAppRole(user.appRole);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [user]);

  if (!user) return null;

  const handleFileStaged = (file: File) => {
    setStagedAvatarFile(file);
    setAvatarChanged(true);
    setAvatarCleared(false);
  };

  const handleAvatarRemoved = () => {
    setStagedAvatarFile(null);
    setAvatarChanged(true);
    setAvatarCleared(true);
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

  const executeSubmit = async ({ includeEmail }: { includeEmail: boolean }) => {
    setSubmitError(null);

    // Upload avatar bytes before the profile mutation so the DB path write and
    // the Storage object land as close together as possible. Path is stable:
    // "${userId}/avatar.webp" — upsert: true overwrites on retry.
    // Capture the returned path so we use the actual stored path rather than
    // reconstructing it client-side (avoids drift if the path format changes).
    let uploadedAvatarPath: string | undefined;
    if (stagedAvatarFile && avatarChanged && !avatarCleared) {
      setIsUploadingAvatar(true);
      try {
        uploadedAvatarPath = await uploadAvatar(stagedAvatarFile, user.id);
      } catch (err) {
        reportError(err instanceof Error ? err : new Error("Avatar upload failed"), {
          source: "edit-user-dialog",
          userId: user.id,
        });
        setSubmitError(getUploadErrorMessage(err, "Could not upload avatar. Please try again."));
        return;
      } finally {
        setIsUploadingAvatar(false);
      }
    }

    const profileChanged =
      firstName !== (user.firstName ?? "") || lastName !== (user.lastName ?? "") || avatarChanged;
    const roleChanged = appRole !== user.appRole;
    const emailChanged = includeEmail && email !== user.email;

    // Run the three mutations in parallel. They are independent (different
    // RPCs/Server Actions, different tables/columns). Promise.allSettled lets
    // us roll partial failures into submitError without aborting the others.
    const tasks: Array<Promise<unknown>> = [];
    if (profileChanged) {
      tasks.push(
        updateProfile.mutateAsync({
          userId: user.id,
          firstName,
          lastName,
          // Use the actual uploaded path instead of a reconstructed client-side path.
          avatarUrl: uploadedAvatarPath,
          clearAvatar: avatarCleared,
        }),
      );
    }
    if (roleChanged) {
      tasks.push(updateRole.mutateAsync({ userId: user.id, newRole: appRole }));
    }
    if (emailChanged) {
      tasks.push(updateEmail.mutateAsync({ userId: user.id, newEmail: email }));
    }

    const results = await Promise.allSettled(tasks);
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");

    if (failures.length === 0) {
      toast.success("Changes saved.");
      onClose();
      return;
    }

    const message = failures
      .map((f) => (f.reason instanceof Error ? f.reason.message : String(f.reason)))
      .join(" / ");
    setSubmitError(message || "Something went wrong. Please try again.");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    if (!hasChanges()) {
      toast.info("No changes to save.");
      return;
    }

    if (!validate()) return;

    if (email !== user.email) {
      setShowEmailConfirm(true);
      return;
    }

    await executeSubmit({ includeEmail: false });
  };

  const handleEmailConfirm = async () => {
    await executeSubmit({ includeEmail: true });
    setShowEmailConfirm(false);
  };

  const handleEmailCancel = () => {
    setShowEmailConfirm(false);
    // Edit dialog reopens automatically (open={user !== null && !showEmailConfirm}).
    // No mutations, no toast — user returns to the form to review their changes.
  };

  return (
    <>
      <Dialog
        open={user !== null && !showEmailConfirm}
        onOpenChange={(open) => {
          if (!open && !isBusy && !showEmailConfirm) onClose();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>{user.email}</DialogDescription>
          </DialogHeader>

          {/* gap-4 is correct in dialog context (gap-6 is for full-page forms) */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <AvatarUploader
              currentAvatarUrl={user.avatarUrl}
              firstName={firstName || (user.firstName ?? "")}
              lastName={lastName || (user.lastName ?? "")}
              email={user.email}
              onFileStaged={handleFileStaged}
              onAvatarRemoved={handleAvatarRemoved}
            />

            <div className="grid gap-2">
              <Label htmlFor="edit-first-name">First name</Label>
              <Input
                id="edit-first-name"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                autoComplete="off"
                aria-required="true"
                aria-invalid={!!fieldErrors.firstName}
                aria-describedby="edit-first-name-error"
              />
              <p
                id="edit-first-name-error"
                role="alert"
                aria-live="assertive"
                className="text-destructive text-sm empty:hidden"
              >
                {fieldErrors.firstName ?? ""}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-last-name">Last name</Label>
              <Input
                id="edit-last-name"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                autoComplete="off"
                aria-required="true"
                aria-invalid={!!fieldErrors.lastName}
                aria-describedby="edit-last-name-error"
              />
              <p
                id="edit-last-name-error"
                role="alert"
                aria-live="assertive"
                className="text-destructive text-sm empty:hidden"
              >
                {fieldErrors.lastName ?? ""}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-email">Email</Label>
              <Input
                id="edit-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="off"
                aria-required="true"
                aria-invalid={!!fieldErrors.email}
                aria-describedby="edit-email-hint edit-email-error"
              />
              <p id="edit-email-hint" className="text-muted-foreground text-xs leading-none">
                Sign-in email updates instantly. User isn&apos;t notified.
              </p>
              <p
                id="edit-email-error"
                role="alert"
                aria-live="assertive"
                className="text-destructive text-sm empty:hidden"
              >
                {fieldErrors.email ?? ""}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-role">Role</Label>
              <Select value={appRole} onValueChange={(v) => setAppRole(v as "admin" | "standard")}>
                <SelectTrigger
                  id="edit-role"
                  aria-required="true"
                  aria-invalid={!!fieldErrors.appRole}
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
              <p
                id="edit-role-error"
                role="alert"
                aria-live="assertive"
                className="text-destructive text-sm empty:hidden"
              >
                {fieldErrors.appRole ?? ""}
              </p>
            </div>

            {submitError && (
              <div
                role="alert"
                aria-live="assertive"
                aria-atomic="true"
                className="border-destructive/30 bg-destructive/5 mt-4 rounded-md border px-3 py-2"
              >
                <p className="text-destructive text-sm">{submitError}</p>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={isBusy}>
                Cancel
              </Button>
              <Button type="submit" disabled={isBusy} aria-busy={isBusy}>
                {isBusy ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save changes"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Email change confirmation. Pending guard prevents double-submit and
          stops ESC from closing while mutations are in-flight. */}
      <AlertDialog
        open={showEmailConfirm}
        onOpenChange={(open) => {
          if (!open && !isBusy) setShowEmailConfirm(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change email address?</AlertDialogTitle>
            <AlertDialogDescription>
              Change email from <span className="text-foreground font-medium">{user.email}</span> to{" "}
              <span className="text-foreground font-medium">{email}</span>? This takes effect
              immediately. The user is not notified.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleEmailCancel} disabled={isBusy}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleEmailConfirm} disabled={isBusy} aria-busy={isBusy}>
              {isBusy ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Change email"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
