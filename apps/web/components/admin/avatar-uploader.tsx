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

export function AvatarUploader({
  currentAvatarUrl,
  firstName,
  lastName,
  email,
  onFileStaged,
  onAvatarRemoved,
}: AvatarUploaderProps) {
  const [stagedObjectUrl, setStagedObjectUrl] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stagedObjectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    setStagedObjectUrl((prev) => {
      if (prev) {
        URL.revokeObjectURL(prev);
        stagedObjectUrlRef.current = null;
      }
      return null;
    });
    setRemoved(false);
    setValidationError(null);
  }, [currentAvatarUrl]);

  useEffect(() => {
    return () => {
      if (stagedObjectUrlRef.current) URL.revokeObjectURL(stagedObjectUrlRef.current);
    };
  }, []);

  const previewUrl: string | null = removed ? null : (stagedObjectUrl ?? currentAvatarUrl);

  const hasAvatar = !removed && (currentAvatarUrl !== null || stagedObjectUrl !== null);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      setValidationError(
        errorText(new AppError("file_over_limit", { values: { maxMb: MAX_FILE_SIZE_MB } })),
      );
      return;
    }

    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setValidationError(errorText(new AppError("image_invalid")));
      return;
    }

    if (stagedObjectUrlRef.current) URL.revokeObjectURL(stagedObjectUrlRef.current);

    const url = URL.createObjectURL(file);
    stagedObjectUrlRef.current = url;
    setStagedObjectUrl(url);
    setRemoved(false);
    setValidationError(null);
    onFileStaged(file);
  };

  const openFilePicker = () => fileInputRef.current?.click();

  const handleRemove = () => {
    if (stagedObjectUrlRef.current) {
      URL.revokeObjectURL(stagedObjectUrlRef.current);
      stagedObjectUrlRef.current = null;
      setStagedObjectUrl(null);
    }
    setRemoved(true);
    setValidationError(null);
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
          accept="image/jpeg,image/png,image/webp,image/gif"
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
