"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { adminUsersQueryOptions, type AdminUser } from "@repo/hooks";
import type { AdminEditUserInput } from "@repo/validators";
import { uploadAvatar } from "@repo/storage";
import { reportFailure } from "@/lib/errors/report-failure";
import { savePartsInOrder, type PartsFailure, type SavePart } from "@/lib/errors/save-parts";
import { reportLostUploadLog } from "@/lib/storage/report-lost-upload-log";
import { useAdminUpdateEmail, useAdminUpdateProfile } from "@/lib/hooks/use-admin-update-user";
import { useUpdateUserRole } from "@/lib/hooks/use-admin-users";
import { makeNextReadFresh, saveWithAvatar } from "@/lib/storage/save-with-avatar";

export type AvatarChange = { kind: "none" } | { kind: "remove" } | { kind: "upload"; file: File };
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
    const search = adminUsersQueryOptions(createClient(), { search: user.id });
    await makeNextReadFresh(queryClient, search.queryKey);
    const { users } = await queryClient.fetchQuery(search);
    return users.find(({ id }) => id === user.id);
  }

  async function replacePhoto(file: File): Promise<string> {
    await claimProfile();
    return uploadAvatar(file, user.id, reportLostUploadLog).catch((error: unknown) => {
      throw reportFailure("edit-user-dialog.avatar", error, { userId: user.id });
    });
  }

  function changedParts(values: AdminEditUserInput, avatar: AvatarChange): UserPart[] {
    const { appRole, email } = savedRef.current;
    const nameChanged = Object.keys(changedNames(savedRef.current, values)).length > 0;
    return [
      ...(nameChanged || avatar.kind !== "none" ? (["profile"] as const) : []),
      ...(values.appRole !== appRole ? (["role"] as const) : []),
      ...(values.email !== email ? (["email"] as const) : []),
    ];
  }

  async function saveInOrder(values: AdminEditUserInput, avatar: AvatarChange) {
    const { appRole, email } = values;
    const changed = changedParts(values, avatar);
    const avatarUrl = avatar.kind === "upload" ? await replacePhoto(avatar.file) : undefined;
    const clearAvatar = avatar.kind === "remove";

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

  async function saveUser(values: AdminEditUserInput, avatar: AvatarChange) {
    setIsSaving(true);
    try {
      return await saveInOrder(values, avatar);
    } finally {
      setIsSaving(false);
    }
  }

  function isPromotionWithNewEmail({ appRole, email }: AdminEditUserInput) {
    const saved = savedRef.current;
    return appRole === "admin" && saved.appRole !== "admin" && email !== saved.email;
  }

  const readSaved = () => savedRef.current;

  return { saveUser, isSaving, readSaved, changedParts, isPromotionWithNewEmail };
}
