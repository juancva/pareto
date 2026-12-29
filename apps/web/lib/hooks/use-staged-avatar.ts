"use client";

import { useEffect, useState } from "react";
import { AppError } from "@repo/db/errors";

export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_FILE_SIZE_MB = 5;

export type StagedAvatar =
  { kind: "unchanged" } | { kind: "removed" } | { kind: "new"; file: File; previewUrl: string };

const UNCHANGED: StagedAvatar = { kind: "unchanged" };

function fileProblem(file: File): AppError | null {
  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return new AppError("file_over_limit", { values: { maxMb: MAX_FILE_SIZE_MB } });
  }
  return ACCEPTED_IMAGE_TYPES.includes(file.type) ? null : new AppError("image_invalid");
}

export function useStagedAvatar() {
  const [staged, setStaged] = useState<StagedAvatar>(UNCHANGED);
  const [problem, setProblem] = useState<AppError | null>(null);
  const previewUrl = staged.kind === "new" ? staged.previewUrl : null;

  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const replace = (next: StagedAvatar, refused: AppError | null = null) => {
    setStaged(next);
    setProblem(refused);
  };

  return {
    staged,
    problem,
    shownUrl: (savedUrl: string | null) => (staged.kind === "unchanged" ? savedUrl : previewUrl),
    choose: (file: File) => {
      const refused = fileProblem(file);
      if (refused) replace(UNCHANGED, refused);
      else replace({ kind: "new", file, previewUrl: URL.createObjectURL(file) });
    },
    remove: () => replace({ kind: "removed" }),
    markSaved: () => setStaged((current) => (current === staged ? UNCHANGED : current)),
    discard: () => replace(UNCHANGED),
  };
}
