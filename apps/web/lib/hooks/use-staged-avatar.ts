"use client";

import { useState } from "react";
import { uploadAvatar } from "@repo/storage";
import { reportLostUploadLog } from "@/lib/storage/report-lost-upload-log";

type StagedAvatar = { kind: "unchanged" } | { kind: "removed" } | { kind: "new"; file: File };

const UNCHANGED: StagedAvatar = { kind: "unchanged" };

interface AvatarDraft {
  staged: StagedAvatar;
  revision: number;
}

const cleared = ({ revision }: AvatarDraft): AvatarDraft => ({
  staged: UNCHANGED,
  revision: revision + 1,
});

export function useStagedAvatar(userId: string) {
  const [{ staged, revision }, setState] = useState<AvatarDraft>({
    staged: UNCHANGED,
    revision: 0,
  });
  const [isUploading, setIsUploading] = useState(false);

  const setStaged = (next: StagedAvatar) => setState((current) => ({ ...current, staged: next }));

  const upload = async (): Promise<string | undefined> => {
    if (staged.kind !== "new") return undefined;
    setIsUploading(true);
    try {
      return await uploadAvatar(staged.file, userId, reportLostUploadLog);
    } finally {
      setIsUploading(false);
    }
  };

  const markSaved = () =>
    setState((current) =>
      staged.kind === "unchanged" || current.staged !== staged ? current : cleared(current),
    );

  return {
    isChanged: staged.kind !== "unchanged",
    isRemoved: staged.kind === "removed",
    isUploading,
    stage: (file: File) => setStaged({ kind: "new", file }),
    remove: () => setStaged({ kind: "removed" }),
    markSaved,
    discard: () => setState(cleared),
    revision,
    upload,
  };
}
