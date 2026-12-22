"use client";

import { useRef, useState } from "react";
import type { AdminUser } from "@repo/hooks";
import type { AdminEditUserInput } from "@repo/validators";
import { getUploadErrorMessage, uploadAvatar } from "@repo/storage";
import { useAdminUpdateEmail, useAdminUpdateProfile } from "@/lib/hooks/use-admin-update-user";
import { useUpdateUserRole } from "@/lib/hooks/use-admin-users";
import { reportError } from "@/lib/observability";

export type AvatarChange = { kind: "none" } | { kind: "remove" } | { kind: "upload"; file: File };

async function uploadAvatarOrExplain(file: File, userId: string): Promise<string> {
  try {
    return await uploadAvatar(file, userId);
  } catch (error) {
    reportError(error instanceof Error ? error : new Error("Avatar upload failed"), {
      source: "edit-user-dialog",
      userId,
    });
    throw new Error(getUploadErrorMessage(error, "Could not upload avatar. Please try again."), {
      cause: error,
    });
  }
}

export function useSaveUser(user: AdminUser) {
  const savedRef = useRef({ updatedAt: user.updatedAt, appRole: user.appRole, email: user.email });
  const [isSaving, setIsSaving] = useState(false);
  const { mutateAsync: updateProfile } = useAdminUpdateProfile();
  const { mutateAsync: updateRole } = useUpdateUserRole();
  const { mutateAsync: updateEmail } = useAdminUpdateEmail();

  async function saveProfile(
    fields: Omit<Parameters<typeof updateProfile>[0], "userId" | "expectedUpdatedAt">,
  ) {
    const { updated_at } = await updateProfile({
      ...fields,
      userId: user.id,
      expectedUpdatedAt: savedRef.current.updatedAt,
    });
    savedRef.current.updatedAt = updated_at;
  }

  const claimProfile = () => saveProfile({});

  async function replaceAvatar(file: File) {
    await claimProfile();
    return uploadAvatarOrExplain(file, user.id);
  }

  async function saveInOrder(values: AdminEditUserInput, avatar: AvatarChange) {
    const avatarUrl = avatar.kind === "upload" ? await replaceAvatar(avatar.file) : undefined;
    await saveProfile({
      firstName: values.firstName,
      lastName: values.lastName,
      avatarUrl,
      clearAvatar: avatar.kind === "remove",
    });
    if (values.appRole !== savedRef.current.appRole) {
      const { updated_at } = await updateRole({
        userId: user.id,
        newRole: values.appRole,
        expectedUpdatedAt: savedRef.current.updatedAt,
      });
      savedRef.current.updatedAt = updated_at;
      savedRef.current.appRole = values.appRole;
    }
    if (values.email !== savedRef.current.email) {
      await updateEmail({
        userId: user.id,
        newEmail: values.email,
        expectedUpdatedAt: savedRef.current.updatedAt,
      });
      savedRef.current.email = values.email;
    }
  }

  async function saveUser(values: AdminEditUserInput, avatar: AvatarChange) {
    setIsSaving(true);
    try {
      await saveInOrder(values, avatar);
    } finally {
      setIsSaving(false);
    }
  }

  function isPromotionWithNewEmail({ appRole, email }: AdminEditUserInput) {
    const saved = savedRef.current;
    return appRole === "admin" && saved.appRole !== "admin" && email !== saved.email;
  }

  return { saveUser, isSaving, isPromotionWithNewEmail };
}
