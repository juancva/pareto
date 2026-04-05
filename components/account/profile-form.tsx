"use client";

import { useRef, useState } from "react";
import { toast } from "@/components/ui/sonner";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserAvatar } from "@/components/user-avatar";
import { useUpdateProfile } from "@/lib/hooks/use-profile";
import { uploadAvatar, getClientSignedUrl } from "@/lib/storage/avatars";
import { reportError } from "@/lib/observability";

const profileSchema = z.object({
  firstName: z
    .string()
    .min(2, "First name must be at least 2 characters")
    .max(100, "First name must be 100 characters or fewer"),
  lastName: z
    .string()
    .min(2, "Last name must be at least 2 characters")
    .max(100, "Last name must be 100 characters or fewer"),
});

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

interface ProfileFormProps {
  initialFirstName: string;
  initialLastName: string;
  avatarUrl: string | null;
  email?: string;
  userId: string;
}

export function ProfileForm({
  initialFirstName,
  initialLastName,
  avatarUrl,
  email,
  userId,
}: ProfileFormProps) {
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState(avatarUrl);
  const [fieldErrors, setFieldErrors] = useState<{
    firstName?: string;
    lastName?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const updateProfile = useUpdateProfile();

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || isUploading) return;

    // Reset file input so same file can be re-selected
    e.target.value = "";

    if (file.size > MAX_FILE_SIZE) {
      setAvatarError("File must be smaller than 5 MB.");
      return;
    }

    setAvatarError(null);
    setIsUploading(true);

    try {
      const avatarPath = await uploadAvatar(file, userId);
      const [, signedUrl] = await Promise.all([
        updateProfile.mutateAsync({ avatarUrl: avatarPath }),
        getClientSignedUrl(avatarPath),
      ]);
      if (signedUrl) {
        setCurrentAvatarUrl(signedUrl);
        toast.success("Avatar updated.");
      } else {
        // Profile updated but signed URL failed; trigger refetch
        toast.success("Avatar updated. Refresh to see the change.");
      }
    } catch (err: unknown) {
      setAvatarError("Failed to upload avatar. Please try again.");
      reportError(err instanceof Error ? err : new Error("Avatar upload failed"), {
        userId,
        fileName: file.name,
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleAvatarRemove = async () => {
    setAvatarError(null);
    setIsUploading(true);

    try {
      // Avatar file is preserved in storage; removal only clears the profile reference.
      await updateProfile.mutateAsync({ avatarUrl: null });
      setCurrentAvatarUrl(null);
      toast.success("Avatar removed.");
    } catch (err: unknown) {
      setAvatarError("Failed to remove avatar. Please try again.");
      reportError(err instanceof Error ? err : new Error("Avatar remove failed"), { userId });
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (updateProfile.isPending || isUploading) return;
    setSubmitError(null);
    setFieldErrors({});

    const parsed = profileSchema.safeParse({ firstName, lastName });
    if (!parsed.success) {
      const errors: { firstName?: string; lastName?: string } = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as "firstName" | "lastName";
        errors[field] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    try {
      // Only firstName/lastName — avatarUrl is updated separately via handleAvatarUpload.
      // The hook treats undefined as "keep existing" and null as "clear to NULL".
      await updateProfile.mutateAsync({
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
      });
      toast.success("Profile updated.");
    } catch (err: unknown) {
      reportError(err instanceof Error ? err : new Error("Profile update failed"), {
        source: "profile-form",
      });
      setSubmitError("Failed to update profile. Please try again.");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <UserAvatar
          src={currentAvatarUrl}
          firstName={firstName || initialFirstName}
          lastName={lastName || initialLastName}
          email={email}
          size="lg"
        />
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isUploading}
            className="min-w-[120px]"
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploading ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Uploading...
              </>
            ) : (
              "Upload photo"
            )}
          </Button>
          {currentAvatarUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isUploading}
              onClick={handleAvatarRemove}
            >
              Remove
            </Button>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          aria-label="Upload profile photo"
          className="sr-only"
          tabIndex={-1}
          onChange={handleAvatarUpload}
        />
      </div>
      {avatarError && (
        <p role="alert" className="text-destructive text-sm">
          {avatarError}
        </p>
      )}

      <div className="grid gap-2">
        <Label htmlFor="first-name">First name</Label>
        <Input
          id="first-name"
          type="text"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          autoComplete="given-name"
          aria-describedby={fieldErrors.firstName ? "first-name-error" : undefined}
        />
        {fieldErrors.firstName && (
          <p id="first-name-error" role="alert" className="text-destructive text-sm">
            {fieldErrors.firstName}
          </p>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="last-name">Last name</Label>
        <Input
          id="last-name"
          type="text"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          autoComplete="family-name"
          aria-describedby={fieldErrors.lastName ? "last-name-error" : undefined}
        />
        {fieldErrors.lastName && (
          <p id="last-name-error" role="alert" className="text-destructive text-sm">
            {fieldErrors.lastName}
          </p>
        )}
      </div>

      {submitError && (
        <p role="alert" className="text-destructive text-sm">
          {submitError}
        </p>
      )}

      <div className="flex justify-end">
        <Button type="submit" disabled={updateProfile.isPending || isUploading}>
          {updateProfile.isPending ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
