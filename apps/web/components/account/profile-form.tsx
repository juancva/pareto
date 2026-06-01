"use client";

import { useEffect, useState } from "react";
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
import { uploadAvatar } from "@/lib/storage/avatars";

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

  // Staged avatar state: bytes live here until the user clicks Save.
  // ADR-0120 / form-patterns §"Field persistence model": file edits are staged,
  // not uploaded eagerly. uploadAvatar is called atomically in handleSubmit.
  const [stagedAvatarFile, setStagedAvatarFile] = useState<File | null>(null);
  const [avatarRemoved, setAvatarRemoved] = useState(false);

  // Hydration guard: account-settings-view.tsx prefetches the profile query and
  // wraps this component in HydrationBoundary, which warms the CLIENT cache so
  // the form appears instantly after mount. However, ProfileForm renders inside
  // a streamed Suspense boundary where the prefetched cache does not reliably
  // reach the SSR render of this client component, so the server still emits
  // the skeleton. The `mounted` gate makes the client's first render match that
  // skeleton deterministically, then upgrades to the form (with data already
  // warm from the HydrationBoundary). Same pattern as appearance-settings.tsx.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- post-hydration flag
    setMounted(true);
  }, []);

  // isSavingAvatar: true during the uploadAvatar call (before updateProfile.mutateAsync).
  // updateProfile.isPending covers the DB write phase. Together they close the
  // double-submit window: isPending is false while the upload runs, so without
  // this flag a second click would fire concurrent uploads.
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!mounted || isLoading || !profile) {
    return (
      // aria-busy signals the pending state to assistive tech; the sr-only span
      // gives screen readers a stable text label. aria-live is intentionally
      // omitted here: an aria-busy container with aria-live can produce
      // conflicting announcements when the skeleton mounts/unmounts.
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

  // isDirty: any staged change (text fields OR avatar) enables the Save button.
  const isDirty =
    firstNameField.isDirty || lastNameField.isDirty || stagedAvatarFile !== null || avatarRemoved;

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Re-entry guard: blocks double-submit during both the upload phase
    // (isSavingAvatar) and the DB write phase (updateProfile.isPending).
    if (updateProfile.isPending || isSavingAvatar) return;
    setSubmitError(null);
    setFieldErrors({});

    // Step 1: validate text fields.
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

    // Step 2: upload avatar bytes if staged (before the profile mutation so the
    // DB write and the Storage write land in one perceived round-trip).
    // uploadAvatar returns the stable path "${userId}/avatar.webp".
    let uploadedAvatarPath: string | undefined;
    if (stagedAvatarFile) {
      setIsSavingAvatar(true);
      try {
        uploadedAvatarPath = await uploadAvatar(stagedAvatarFile, profile.id);
      } catch (err: unknown) {
        reportError(err instanceof Error ? err : new Error("Avatar upload failed"), {
          source: "profile-form",
        });
        setSubmitError(handleError(err));
        return; // abort — don't save names either; user needs to retry the whole form
      } finally {
        setIsSavingAvatar(false);
      }
    }

    // Step 3: build the avatar payload with explicit mutual exclusion so the two
    // cases (upload vs remove) cannot overwrite each other's intent.
    const avatarPayload: { avatarUrl?: string | null } = {};
    if (uploadedAvatarPath !== undefined) avatarPayload.avatarUrl = uploadedAvatarPath;
    else if (avatarRemoved) avatarPayload.avatarUrl = null;

    // Step 4: single mutation with all changes (names + optional avatar).
    // useUpdateProfile.onSuccess invalidates profileKeys.mine() -> useProfile
    // refetches -> profile.updatedAt advances -> derived avatarUrl cache-bust
    // query string changes -> browser reloads the new image.
    try {
      await updateProfile.mutateAsync({
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        ...avatarPayload,
      });
      // Local state now matches server: clear dirty so future realtime updates
      // can sync without colliding with stale "in-progress" guards.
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
        <Button
          type="submit"
          disabled={!isDirty || isBusy}
          aria-busy={isBusy}
        >
          {isBusy ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
