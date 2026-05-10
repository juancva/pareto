"use client";

import { useState } from "react";
import { toast } from "@/components/ui/sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AvatarUploader } from "@/components/admin/avatar-uploader";
import { useUpdateProfile } from "@pareto/hooks";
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
  const [isUploading, setIsUploading] = useState(false);

  const updateProfile = useUpdateProfile();

  // Called by AvatarUploader after successful upload or remove click.
  // Immediately persists the new avatar path via the profile RPC.
  const handleAvatarChange = async (signedUrl: string | null) => {
    try {
      if (signedUrl === null) {
        // Remove: clear avatar_url in the profile
        await updateProfile.mutateAsync({ avatarUrl: null });
        setCurrentAvatarUrl(null);
        toast.success("Avatar removed.");
      } else {
        // Upload: the signed URL is for display; persist the storage path.
        // Derive path from signed URL is not reliable, so we re-upload here.
        // Instead: AvatarUploader already uploaded the file and gives us the signed URL.
        // We need the storage path to persist — use a custom approach.
        // Because AvatarUploader only returns the signed URL (not the path), we need
        // to derive the path deterministically. The pattern is always `{userId}/avatar.webp`.
        const avatarPath = `${userId}/avatar.webp`;
        await updateProfile.mutateAsync({ avatarUrl: avatarPath });
        setCurrentAvatarUrl(signedUrl);
      }
    } catch (err: unknown) {
      reportError(err instanceof Error ? err : new Error("Avatar persist failed"), {
        source: "profile-form",
        userId,
      });
      toast.error("Failed to update avatar. Please try again.");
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
      <AvatarUploader
        userId={userId}
        currentAvatarUrl={currentAvatarUrl}
        firstName={firstName || initialFirstName}
        lastName={lastName || initialLastName}
        email={email}
        onAvatarChange={handleAvatarChange}
        onUploadStateChange={setIsUploading}
      />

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
