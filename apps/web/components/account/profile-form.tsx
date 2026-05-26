"use client";

import { useState } from "react";
import { toast } from "@/components/ui/sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { AvatarUploader } from "@/components/admin/avatar-uploader";
import { useProfile, useUpdateProfile, useServerSyncedField } from "@pareto/hooks";
import { handleError } from "@pareto/db/errors";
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

const FIELD_KEYS = ["firstName", "lastName"] as const;
type FieldKey = (typeof FIELD_KEYS)[number];

function isFieldKey(value: unknown): value is FieldKey {
  return typeof value === "string" && (FIELD_KEYS as readonly string[]).includes(value);
}

export function ProfileForm() {
  const { data: profile, isLoading, isError, refetch } = useProfile();
  const updateProfile = useUpdateProfile();

  // useProfile() maps raw.avatar_url -> full public URL with updated_at cache-bust
  // baked in by getPublicStorageUrl (packages/db/src/storage.ts).
  const avatarUrl = profile?.avatarUrl ?? null;

  // useServerSyncedField encapsulates the dirty-flag + render-time sync pattern
  // (see packages/hooks/src/use-server-synced-field.ts). `undefined` from the
  // server is treated as "not yet loaded"; nulls are absorbed as empty strings
  // via the fallback arg.
  const firstNameField = useServerSyncedField(profile?.firstName ?? undefined, "");
  const lastNameField = useServerSyncedField(profile?.lastName ?? undefined, "");

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  if (isLoading || !profile) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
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

  const handleAvatarChange = async (publicUrl: string | null) => {
    try {
      if (publicUrl === null) {
        await updateProfile.mutateAsync({ avatarUrl: null });
        toast.success("Avatar removed.");
      } else {
        const newAvatarPath = `${profile.id}/avatar.webp`;
        await updateProfile.mutateAsync({ avatarUrl: newAvatarPath });
        // useUpdateProfile.onSuccess invalidates profileKeys.mine() -> useProfile
        // refetches -> profile.updatedAt advances -> derived avatarUrl cache-bust
        // query string changes -> browser reloads the new image.
      }
    } catch (err: unknown) {
      reportError(err instanceof Error ? err : new Error("Avatar persist failed"), {
        source: "profile-form",
        userId: profile.id,
      });
      // Avatar runs outside the form submit lifecycle; toast is correct here
      // (setSubmitError is scoped to the Save button below).
      toast.error(handleError(err));
    }
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (updateProfile.isPending || isUploading) return;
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

    try {
      await updateProfile.mutateAsync({
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
      });
      // Local state now matches server: clear dirty so future realtime updates
      // can sync without colliding with stale "in-progress" guards.
      firstNameField.resetDirty();
      lastNameField.resetDirty();
      toast.success("Profile updated.");
    } catch (err: unknown) {
      reportError(err instanceof Error ? err : new Error("Profile update failed"), {
        source: "profile-form",
      });
      setSubmitError(handleError(err));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <AvatarUploader
        userId={profile.id}
        currentAvatarUrl={avatarUrl}
        firstName={firstNameField.value || (profile.firstName ?? "")}
        lastName={lastNameField.value || (profile.lastName ?? "")}
        email={profile.email}
        onAvatarChange={handleAvatarChange}
        onUploadStateChange={setIsUploading}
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
        <Button
          type="submit"
          disabled={updateProfile.isPending || isUploading}
          aria-busy={updateProfile.isPending}
        >
          {updateProfile.isPending ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
