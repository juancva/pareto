"use client";

import { useRef, useState, useEffect } from "react";
import { Pencil } from "lucide-react";
import { AppError, errorText } from "@repo/db/errors";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";

const MAX_FILE_SIZE_MB = 5;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export interface AvatarUploaderProps {
  currentAvatarUrl: string | null;
  firstName: string;
  lastName: string;
  email?: string;
  onFileStaged: (file: File) => void;
  onAvatarRemoved: () => void;
}

function fileProblem(file: File): AppError | null {
  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return new AppError("file_over_limit", { values: { maxMb: MAX_FILE_SIZE_MB } });
  }
  return ACCEPTED_IMAGE_TYPES.includes(file.type) ? null : new AppError("image_invalid");
}

function useUnsavedPhoto(savedUrl: string | null) {
  const [unsaved, setUnsaved] = useState<{ url: string | null } | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [startedFromUrl, setStartedFromUrl] = useState(savedUrl);

  if (savedUrl !== startedFromUrl) {
    setStartedFromUrl(savedUrl);
    setUnsaved(null);
    setValidationError(null);
  }

  useEffect(() => {
    const objectUrl = unsaved?.url;
    if (!objectUrl) return;
    return () => URL.revokeObjectURL(objectUrl);
  }, [unsaved]);

  const choose = (file: File): boolean => {
    const problem = fileProblem(file);
    setValidationError(problem && errorText(problem));
    if (!problem) setUnsaved({ url: URL.createObjectURL(file) });
    return !problem;
  };

  const remove = () => {
    setUnsaved({ url: null });
    setValidationError(null);
  };

  return { previewUrl: unsaved ? unsaved.url : savedUrl, validationError, choose, remove };
}

export function AvatarUploader({
  currentAvatarUrl,
  firstName,
  lastName,
  email,
  onFileStaged,
  onAvatarRemoved,
}: AvatarUploaderProps) {
  const { previewUrl, validationError, choose, remove } = useUnsavedPhoto(currentAvatarUrl);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasAvatar = previewUrl !== null;

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file && choose(file)) onFileStaged(file);
  };

  const openFilePicker = () => fileInputRef.current?.click();

  const handleRemove = () => {
    remove();
    onAvatarRemoved();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        <button
          type="button"
          className="group focus-visible:ring-ring/50 relative shrink-0 rounded-full outline-none focus-visible:ring-3"
          onClick={openFilePicker}
          aria-label={hasAvatar ? "Change profile photo" : "Upload profile photo"}
        >
          <UserAvatar
            src={previewUrl}
            firstName={firstName}
            lastName={lastName}
            email={email}
            size="lg"
          />
          <span
            aria-hidden="true"
            className="bg-foreground/60 absolute inset-0 flex items-center justify-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            <Pencil className="text-background size-4" />
          </span>
        </button>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="default"
            className="min-w-32"
            onClick={openFilePicker}
          >
            {hasAvatar ? "Change photo" : "Upload photo"}
          </Button>
          {hasAvatar && (
            <Button type="button" variant="ghost" size="default" onClick={handleRemove}>
              Remove
            </Button>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          aria-hidden="true"
          className="sr-only"
          tabIndex={-1}
          onChange={handleSelect}
        />
      </div>
      <p role="alert" aria-live="assertive" className="text-destructive text-sm empty:hidden">
        {validationError ?? ""}
      </p>
    </div>
  );
}
