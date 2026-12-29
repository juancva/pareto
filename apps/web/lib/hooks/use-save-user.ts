"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { adminUsersQueryOptions, type AdminUser } from "@repo/hooks";
import type { AdminEditUserInput } from "@repo/validators";
import { uploadAvatar } from "@repo/storage";
import {
  loadAdminUsersSearchParams,
  toAdminUsersParams,
} from "@/app/(app)/admin/users/search-params";
import { reportFailure } from "@/lib/errors/report-failure";
import { savePartsInOrder, type PartsFailure, type SavePart } from "@/lib/errors/save-parts";
import { useAdminUpdateEmail, useAdminUpdateProfile } from "@/lib/hooks/use-admin-update-user";
import { useUpdateUserRole } from "@/lib/hooks/use-admin-users";
import type { StagedAvatar } from "@/lib/hooks/use-staged-avatar";
import { makeNextReadFresh, saveWithAvatar } from "@/lib/storage/save-with-avatar";

export type UserPart = "profile" | "role" | "email";

export function valuesOf(user: AdminUser): AdminEditUserInput {
  return {
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    email: user.email,
    appRole: user.appRole,
  };
}

function changedNames(saved: AdminEditUserInput, typed: AdminEditUserInput) {
  const { firstName, lastName } = typed;
  return {
    ...(firstName !== saved.firstName && { firstName }),
    ...(lastName !== saved.lastName && { lastName }),
  };
}

export function changedParts(
  saved: AdminEditUserInput,
  typed: AdminEditUserInput,
  avatar: StagedAvatar,
): UserPart[] {
  const nameChanged = Object.keys(changedNames(saved, typed)).length > 0;
  return [
    ...(nameChanged || avatar.kind !== "unchanged" ? (["profile"] as const) : []),
    ...(typed.appRole !== saved.appRole ? (["role"] as const) : []),
    ...(typed.email !== saved.email ? (["email"] as const) : []),
  ];
}

export function isNewEmailOfAdmin(saved: AdminEditUserInput, typed: AdminEditUserInput) {
  return typed.appRole === "admin" && typed.email !== saved.email;
}

function useUpdatesInSequence({ id: userId, updatedAt }: AdminUser) {
  const versionRef = useRef(updatedAt);
  const { mutateAsync: updateProfile } = useAdminUpdateProfile();
  const { mutateAsync: updateRole } = useUpdateUserRole();
  const { mutateAsync: updateEmail } = useAdminUpdateEmail();

  type ProfileFields = Omit<Parameters<typeof updateProfile>[0], "userId" | "expectedUpdatedAt">;

  const target = () => ({ userId, expectedUpdatedAt: versionRef.current });
  const continueFrom = (written: { updated_at: string }) => {
    versionRef.current = written.updated_at;
  };

  return {
    saveProfile: async (fields: ProfileFields) =>
      continueFrom(await updateProfile({ ...fields, ...target() })),
    saveRole: async (newRole: AdminUser["appRole"]) =>
      continueFrom(await updateRole({ newRole, ...target() })),
    saveEmail: (newEmail: string) => updateEmail({ newEmail, ...target() }),
  };
}

export function useSaveUser(user: AdminUser) {
  const queryClient = useQueryClient();
  const savedRef = useRef(valuesOf(user));
  const [isSaving, setIsSaving] = useState(false);
  const { saveProfile, saveRole, saveEmail } = useUpdatesInSequence(user);

  const claimProfile = () => saveProfile({});

  async function readProfile() {
    const onlyThisUser = toAdminUsersParams(loadAdminUsersSearchParams({}), user.publicId);
    const search = adminUsersQueryOptions(createClient(), onlyThisUser);
    await makeNextReadFresh(queryClient, search.queryKey);
    const { users } = await queryClient.fetchQuery(search);
    return users.find(({ id }) => id === user.id);
  }

  async function replacePhoto(file: File): Promise<string> {
    await claimProfile();
    return uploadAvatar(file, user.id).catch((error: unknown) => {
      throw reportFailure("edit-user-dialog.avatar", error, { userId: user.id });
    });
  }

  async function saveInOrder(values: AdminEditUserInput, avatar: StagedAvatar) {
    const { appRole, email } = values;
    const changed = changedParts(savedRef.current, values, avatar);
    const avatarUrl = avatar.kind === "new" ? await replacePhoto(avatar.file) : undefined;
    const clearAvatar = avatar.kind === "removed";

    const parts: SavePart<UserPart>[] = [
      {
        key: "profile",
        label: "name and photo",
        save: () =>
          saveWithAvatar(
            {
              userId: user.id,
              savedPath: clearAvatar ? null : avatarUrl,
              replacedUrl: user.avatarUrl,
              readProfile,
            },
            () =>
              saveProfile({ ...changedNames(savedRef.current, values), avatarUrl, clearAvatar }),
          ),
      },
      { key: "role", label: "role", save: () => saveRole(appRole) },
      { key: "email", label: "email", save: () => saveEmail(email) },
    ];
    const failure = await savePartsInOrder(parts.filter(({ key }) => changed.includes(key)));
    rememberSaved(values, failure);
    return failure;
  }

  function rememberSaved(values: AdminEditUserInput, failure: PartsFailure<UserPart> | null) {
    const { firstName, lastName, appRole, email } = values;
    const valuesByPart = { profile: { firstName, lastName }, role: { appRole }, email: { email } };
    if (!failure) savedRef.current = values;
    for (const { key } of failure?.saved ?? []) Object.assign(savedRef.current, valuesByPart[key]);
  }

  function whileSaving<Result>(work: Promise<Result>): Promise<Result> {
    setIsSaving(true);
    return work.finally(() => setIsSaving(false));
  }

  const readSaved = () => savedRef.current;

  return {
    saveUser: (values: AdminEditUserInput, avatar: StagedAvatar) =>
      whileSaving(saveInOrder(values, avatar)),
    readLatest: () => whileSaving(readProfile().catch(() => undefined)),
    isSaving,
    readSaved,
  };
}
