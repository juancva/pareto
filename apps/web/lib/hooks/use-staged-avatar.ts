"use client";

import { useState } from "react";
import { removeOlderAvatars, uploadAvatar } from "@repo/storage";
import { reportHiddenFailure } from "@/lib/errors/report-failure";
import { reportLostUploadLog } from "@/lib/storage/report-lost-upload-log";

type StagedAvatar = { kind: "unchanged" } | { kind: "removed" } | { kind: "new"; file: File };

const UNCHANGED: StagedAvatar = { kind: "unchanged" };

export async function forgetReplacedAvatars(userId: string, savedPath: string): Promise<void> {
  await removeOlderAvatars(userId, savedPath).catch((error: unknown) =>
    reportHiddenFailure("avatar.remove-older", error, { userId }),
  );
}

export function useStagedAvatar(userId: string) {
  const [staged, setStaged] = useState<StagedAvatar>(UNCHANGED);
  const [isUploading, setIsUploading] = useState(false);

  const upload = async (): Promise<string | undefined> => {
    if (staged.kind !== "new") return undefined;
    setIsUploading(true);
    try {
      return await uploadAvatar(staged.file, userId, reportLostUploadLog);
    } finally {
      setIsUploading(false);
    }
  };

  return {
    isChanged: staged.kind !== "unchanged",
    isRemoved: staged.kind === "removed",
    isUploading,
    stage: (file: File) => setStaged({ kind: "new", file }),
    remove: () => setStaged({ kind: "removed" }),
    reset: () => setStaged(UNCHANGED),
    upload,
  };
}
