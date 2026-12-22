"use client";

import { useEffect, useState } from "react";
import { toast } from "@/components/ui/sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { AvatarUploader } from "@/components/admin/avatar-uploader";
import { useProfile, useUpdateProfile, useServerSyncedField } from "@repo/hooks";
import { handleError } from "@repo/db/errors";
import { reportError } from "@/lib/observability";
import { getUploadErrorMessage, uploadAvatar } from "@repo/storage";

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

const FIELD_KEYS = ["firstName", "lastName"] as const;
type FieldKey = (typeof FIELD_KEYS)[number];

function isFieldKey(value: unknown): value is FieldKey {
  return typeof value === "string" && (FIELD_KEYS as readonly string[]).includes(value);
}

export function ProfileForm() {
  const { data: profile, isLoading, isError, refetch } = useProfile();
  const updateProfile = useUpdateProfile();

  const avatarUrl = profile?.avatarUrl ?? null;

  const firstNameField = useServerSyncedField(profile?.firstName ?? undefined, "");
  const lastNameField = useServerSyncedField(profile?.lastName ?? undefined, "");

  const [stagedAvatarFile, setStagedAvatarFile] = useState<File | null>(null);
  const [avatarRemoved, setAvatarRemoved] = useState(false);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- post-hydration flag
    setMounted(true);
  }, []);

  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!mounted || isLoading || !profile) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <span className="sr-only">Loading profile</span>
        <div className="flex items-center gap-4">
          <Skeleton className="size-16 rounded-full" />
          <Skeleton className="h-9 w-32" />
        </div>
        <div className="grid gap-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-full" />
        </div>
        <div className="grid gap-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-full" />
        </div>
        <div className="flex justify-end">
          <Skeleton className="h-9 w-28" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="flex flex-col gap-3">
        <p className="text-destructive text-sm">Failed to load your profile.</p>
        <div>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const isDirty =
    firstNameField.isDirty || lastNameField.isDirty || stagedAvatarFile !== null || avatarRemoved;

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (updateProfile.isPending || isSavingAvatar) return;
    setSubmitError(null);
    setFieldErrors({});

    const parsed = profileSchema.safeParse({
      firstName: firstNameField.value,
      lastName: lastNameField.value,
    });
    if (!parsed.success) {
      const errors: Partial<Record<FieldKey, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (isFieldKey(field)) errors[field] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    let uploadedAvatarPath: string | undefined;
    if (stagedAvatarFile) {
      setIsSavingAvatar(true);
      try {
        uploadedAvatarPath = await uploadAvatar(stagedAvatarFile, profile.id);
      } catch (err: unknown) {
        reportError(err instanceof Error ? err : new Error("Avatar upload failed"), {
          source: "profile-form",
        });
        setSubmitError(getUploadErrorMessage(err));
        return;
      } finally {
        setIsSavingAvatar(false);
      }
    }

    const avatarPayload: { avatarUrl?: string | null } = {};
    if (uploadedAvatarPath !== undefined) avatarPayload.avatarUrl = uploadedAvatarPath;
    else if (avatarRemoved) avatarPayload.avatarUrl = null;

    try {
      await updateProfile.mutateAsync({
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        ...avatarPayload,
      });
      firstNameField.resetDirty();
      lastNameField.resetDirty();
      setStagedAvatarFile(null);
      setAvatarRemoved(false);
      toast.success("Profile updated.");
    } catch (err: unknown) {
      reportError(err instanceof Error ? err : new Error("Profile update failed"), {
        source: "profile-form",
      });
      setSubmitError(handleError(err));
    }
  };

  const isBusy = updateProfile.isPending || isSavingAvatar;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <AvatarUploader
        currentAvatarUrl={avatarUrl}
        firstName={firstNameField.value || (profile.firstName ?? "")}
        lastName={lastNameField.value || (profile.lastName ?? "")}
        email={profile.email}
        onFileStaged={(file) => {
          setStagedAvatarFile(file);
          setAvatarRemoved(false);
        }}
        onAvatarRemoved={() => {
          setAvatarRemoved(true);
          setStagedAvatarFile(null);
        }}
      />

      <div className="grid gap-2">
        <Label htmlFor="first-name">First name</Label>
        <Input
          id="first-name"
          type="text"
          value={firstNameField.value}
          onChange={(e) => firstNameField.setValue(e.target.value)}
          autoComplete="given-name"
          aria-required="true"
          aria-invalid={Boolean(fieldErrors.firstName)}
          aria-describedby="first-name-error"
        />
        <p
          id="first-name-error"
          aria-live="polite"
          className="text-destructive text-sm empty:hidden"
        >
          {fieldErrors.firstName ?? ""}
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="last-name">Last name</Label>
        <Input
          id="last-name"
          type="text"
          value={lastNameField.value}
          onChange={(e) => lastNameField.setValue(e.target.value)}
          autoComplete="family-name"
          aria-required="true"
          aria-invalid={Boolean(fieldErrors.lastName)}
          aria-describedby="last-name-error"
        />
        <p
          id="last-name-error"
          aria-live="polite"
          className="text-destructive text-sm empty:hidden"
        >
          {fieldErrors.lastName ?? ""}
        </p>
      </div>

      {submitError && (
        <p role="alert" className="text-destructive text-sm">
          {submitError}
        </p>
      )}

      <div className="flex justify-end">
        <Button type="submit" disabled={!isDirty || isBusy} aria-busy={isBusy}>
          {isBusy ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
