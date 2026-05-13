"use client";

import { useState } from "react";
import { toast } from "@/components/ui/sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { AvatarUploader } from "@/components/admin/avatar-uploader";
import { useProfile, useUpdateProfile } from "@pareto/hooks";
import { getPublicAvatarUrl } from "@/lib/storage/avatars";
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

export function ProfileForm() {
  const { data: profile, isLoading, isError, refetch } = useProfile();
  const updateProfile = useUpdateProfile();

  // SSoT for avatar display: server path (stored as `${userId}/avatar.webp`) is
  // resolved to a public URL on every render, with `profile.updatedAt` as a cache
  // buster. The bucket is public and `upsert: true` means the same URL is reused
  // across uploads -- without the cache-bust the browser would serve the stale
  // bytes after a re-upload from admin or from the user themselves.
  const avatarUrl =
    profile?.avatarUrl != null
      ? `${getPublicAvatarUrl(profile.avatarUrl)}?v=${encodeURIComponent(profile.updatedAt)}`
      : null;

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  // Dirty flags survive Tab transitions; pure focus checks would briefly leave
  // activeElement on document.body during blur->focus, letting realtime overwrite
  // in-progress edits. Cleared after a successful save.
  const [firstNameDirty, setFirstNameDirty] = useState(false);
  const [lastNameDirty, setLastNameDirty] = useState(false);
  // Track last server values we've absorbed into local state so render-time sync
  // only fires when the server value actually changed (React 19 idiom: adjust
  // state during render instead of useEffect + setState). `undefined` sentinel
  // means "never synced" so a real null from the server is distinguishable from
  // initial state and gets absorbed.
  const [lastSyncedFirstName, setLastSyncedFirstName] = useState<string | null | undefined>(
    undefined,
  );
  const [lastSyncedLastName, setLastSyncedLastName] = useState<string | null | undefined>(
    undefined,
  );
  const [fieldErrors, setFieldErrors] = useState<{
    firstName?: string;
    lastName?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // Trade-off: once dirty, local state wins over any server update (realtime or
  // post-save refetch) until the user submits successfully. If the user abandons
  // edits without saving and the profile is updated elsewhere (admin, other device),
  // the stale draft persists. Acceptable for the personal profile surface; revisit
  // with a "discard local changes?" banner if the surface ever shows shared data.
  if (profile && profile.firstName !== lastSyncedFirstName) {
    setLastSyncedFirstName(profile.firstName);
    if (!firstNameDirty) setFirstName(profile.firstName ?? "");
  }
  if (profile && profile.lastName !== lastSyncedLastName) {
    setLastSyncedLastName(profile.lastName);
    if (!lastNameDirty) setLastName(profile.lastName ?? "");
  }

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

  const handleAvatarChange = async (_publicUrl: string | null) => {
    try {
      if (_publicUrl === null) {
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
      toast.error("Failed to update avatar. Please try again.");
    }
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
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
      // Local state now matches server: clear dirty so future realtime updates
      // can sync without colliding with stale "in-progress" guards.
      setFirstNameDirty(false);
      setLastNameDirty(false);
      toast.success("Profile updated.");
    } catch (err: unknown) {
      reportError(err instanceof Error ? err : new Error("Profile update failed"), {
        source: "profile-form",
      });
      setSubmitError("Failed to update profile. Please try again.");
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-busy={updateProfile.isPending}
      className="flex flex-col gap-6"
    >
      <AvatarUploader
        userId={profile.id}
        currentAvatarUrl={avatarUrl}
        firstName={firstName || (profile.firstName ?? "")}
        lastName={lastName || (profile.lastName ?? "")}
        email={profile.email}
        onAvatarChange={handleAvatarChange}
        onUploadStateChange={setIsUploading}
      />

      <div className="grid gap-2">
        <Label htmlFor="first-name">First name</Label>
        <Input
          id="first-name"
          type="text"
          value={firstName}
          onChange={(e) => {
            setFirstName(e.target.value);
            if (!firstNameDirty) setFirstNameDirty(true);
          }}
          autoComplete="given-name"
          aria-invalid={Boolean(fieldErrors.firstName)}
          aria-describedby="first-name-error"
        />
        <p
          id="first-name-error"
          role="alert"
          aria-live="assertive"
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
          value={lastName}
          onChange={(e) => {
            setLastName(e.target.value);
            if (!lastNameDirty) setLastNameDirty(true);
          }}
          autoComplete="family-name"
          aria-invalid={Boolean(fieldErrors.lastName)}
          aria-describedby="last-name-error"
        />
        <p
          id="last-name-error"
          role="alert"
          aria-live="assertive"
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
