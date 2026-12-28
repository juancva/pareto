"use client";

import { useState, type SyntheticEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { createClient } from "@repo/db";
import { ERROR_TEXT, errorText, toAppError } from "@repo/db/errors";
import {
  profileQueryOptions,
  useEditVersion,
  useProfile,
  useServerSyncedField,
  useUpdateProfile,
  type Profile,
} from "@repo/hooks";
import { firstErrorByField } from "@/lib/errors/field-errors";
import { reportFailure } from "@/lib/errors/report-failure";
import { useIsHydrated } from "@/lib/hooks/use-is-hydrated";
import { useStagedAvatar } from "@/lib/hooks/use-staged-avatar";
import { makeNextReadFresh, saveWithAvatar } from "@/lib/storage/save-with-avatar";
import { AvatarUploader } from "@/components/admin/avatar-uploader";
import { ConflictDialog } from "@/components/admin/conflict-dialog";
import { ErrorState } from "@/components/error-state";
import { FormAlert } from "@/components/form-alert";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";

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

type FieldKey = keyof z.infer<typeof profileSchema>;

export function ProfileForm() {
  const { data: profile, isPending, error, refetch } = useProfile();
  const isHydrated = useIsHydrated();

  if (!isHydrated || isPending) return <ProfileFormSkeleton />;
  if (!profile) {
    return (
      <ErrorState
        title="Could not load your profile"
        description={error ? errorText(error) : ERROR_TEXT.not_found}
        onRetry={() => refetch()}
      />
    );
  }
  return <ProfileEditor profile={profile} />;
}

function ProfileFormSkeleton() {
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

function useProfileDraft(profile: Profile) {
  const firstName = useServerSyncedField(profile.firstName ?? undefined, "");
  const lastName = useServerSyncedField(profile.lastName ?? undefined, "");
  const avatar = useStagedAvatar(profile.id);
  const isDirty = firstName.isDirty || lastName.isDirty || avatar.isChanged;
  const { version, continueFrom } = useEditVersion(profile.updatedAt, isDirty);

  return {
    firstName,
    lastName,
    avatar,
    isDirty,
    version,
    markSaved: ({ updatedAt }: Profile) => {
      firstName.markSaved(firstName.value);
      lastName.markSaved(lastName.value);
      avatar.markSaved();
      continueFrom(updatedAt);
    },
    loadLatest: () => {
      firstName.loadLatest();
      lastName.loadLatest();
      avatar.discard();
    },
  };
}

function useSaveProfile(profile: Profile, draft: ReturnType<typeof useProfileDraft>) {
  const queryClient = useQueryClient();
  const updateProfile = useUpdateProfile();
  const { avatar, version, markSaved } = draft;

  const uploadAvatar = () =>
    avatar.upload().catch((error: unknown) => {
      throw reportFailure("profile-form.avatar", error);
    });

  const save = async (names: Partial<z.infer<typeof profileSchema>>) => {
    const avatarUrl = avatar.isRemoved ? null : await uploadAvatar();
    await saveWithAvatar(
      {
        userId: profile.id,
        savedPath: avatarUrl,
        replacedUrl: profile.avatarUrl,
        readProfile: async () => {
          const saved = profileQueryOptions(createClient());
          await makeNextReadFresh(queryClient, saved.queryKey);
          return queryClient.fetchQuery(saved);
        },
      },
      async () =>
        markSaved(
          await updateProfile.mutateAsync({ ...names, avatarUrl, expectedUpdatedAt: version }),
        ),
    );
  };

  return { save, isBusy: updateProfile.isPending || avatar.isUploading };
}

function useProfileEditor(profile: Profile) {
  const draft = useProfileDraft(profile);
  const { firstName, lastName, avatar, isDirty, loadLatest } = draft;
  const { save, isBusy } = useSaveProfile(profile, draft);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [conflictOpen, setConflictOpen] = useState(false);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy) return;
    setSubmitError(null);

    const isNameChanged =
      firstName.value !== (profile.firstName ?? "") || lastName.value !== (profile.lastName ?? "");
    const parsed = (isNameChanged ? profileSchema : z.object({})).safeParse({
      firstName: firstName.value,
      lastName: lastName.value,
    });
    setFieldErrors(parsed.success ? {} : firstErrorByField<FieldKey>(parsed.error.issues));
    if (!parsed.success) {
      const isFirstNameRefused = parsed.error.issues.some(({ path }) => path[0] === "firstName");
      document.getElementById(isFirstNameRefused ? "first-name" : "last-name")?.focus();
      return;
    }

    try {
      await save(parsed.data);
      toast.success("Profile updated.");
    } catch (err: unknown) {
      if (toAppError(err).code === "conflict") setConflictOpen(true);
      else setSubmitError(errorText(err));
    }
  };

  return {
    firstName,
    lastName,
    avatar,
    fieldErrors,
    submitError,
    isBusy,
    isDirty,
    submit,
    conflict: { open: conflictOpen, onOpenChange: setConflictOpen, onLoadLatest: loadLatest },
  };
}

function ProfileEditor({ profile }: { profile: Profile }) {
  const { firstName, lastName, avatar, fieldErrors, isBusy, isDirty, submit, ...status } =
    useProfileEditor(profile);

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <AvatarUploader
        key={avatar.revision}
        currentAvatarUrl={profile.avatarUrl}
        firstName={firstName.value || (profile.firstName ?? "")}
        lastName={lastName.value || (profile.lastName ?? "")}
        email={profile.email}
        onFileStaged={avatar.stage}
        onAvatarRemoved={avatar.remove}
      />
      <TextField
        id="first-name"
        label="First name"
        value={firstName.value}
        onChange={firstName.setValue}
        autoComplete="given-name"
        error={fieldErrors.firstName}
      />
      <TextField
        id="last-name"
        label="Last name"
        value={lastName.value}
        onChange={lastName.setValue}
        autoComplete="family-name"
        error={fieldErrors.lastName}
      />
      <FormAlert message={status.submitError} />
      <div className="flex justify-end">
        <Button type="submit" disabled={!isDirty || isBusy} aria-busy={isBusy}>
          {isBusy ? "Saving..." : "Save changes"}
        </Button>
      </div>
      <ConflictDialog title="Your profile changed somewhere else" {...status.conflict} />
    </form>
  );
}
