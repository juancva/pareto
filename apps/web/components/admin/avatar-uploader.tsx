"use client";

import { useRef, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export interface AvatarUploaderProps {
  /** Server-persisted URL; used as preview fallback before Save. */
  currentAvatarUrl: string | null;
  firstName: string;
  lastName: string;
  email?: string;
  /** Called when a valid file is selected. Parent stores the File for upload on Save. */
  onFileStaged: (file: File) => void;
  /** Called when user clicks Remove. Parent clears the staged file reference. */
  onAvatarRemoved: () => void;
}

/**
 * Staged avatar upload widget. Manages its own client-side preview via
 * URL.createObjectURL — does NOT upload bytes to Storage. The caller is
 * responsible for calling uploadAvatar(stagedFile, userId) on form submit.
 *
 * Preview resolution order:
 *   - removed → null (show initials fallback)
 *   - stagedObjectUrl (local blob preview)
 *   - currentAvatarUrl (server-persisted)
 *
 * Reset behaviour: when currentAvatarUrl changes (post-save invalidation),
 * the component resets staged state so the fresh server URL becomes the
 * new preview baseline.
 *
 * Margin-free: outer spacing is the parent's responsibility.
 */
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

  // When the server URL changes after a successful save, reset staged state so
  // the new server value becomes the baseline. Revoke the blob URL to free memory.
  useEffect(() => {
    setStagedObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setRemoved(false);
    setValidationError(null);
  }, [currentAvatarUrl]);

  // Cleanup blob URL on unmount to prevent memory leaks.
  useEffect(() => {
    return () => {
      if (stagedObjectUrl) URL.revokeObjectURL(stagedObjectUrl);
    };
    // stagedObjectUrl is intentionally not in the dep array: we only need
    // the cleanup on unmount. Mid-session revokes happen in handleSelect and
    // the currentAvatarUrl effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previewUrl: string | null = removed ? null : (stagedObjectUrl ?? currentAvatarUrl);

  const hasAvatar = !removed && (currentAvatarUrl !== null || stagedObjectUrl !== null);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so the same file can be re-selected after a remove.
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      setValidationError("File must be smaller than 5 MB.");
      return;
    }

    if (!file.type.startsWith("image/")) {
      setValidationError("Only image files are allowed.");
      return;
    }

    // Revoke previous blob URL before creating a new one.
    if (stagedObjectUrl) URL.revokeObjectURL(stagedObjectUrl);

    const url = URL.createObjectURL(file);
    setStagedObjectUrl(url);
    setRemoved(false);
    setValidationError(null);
    onFileStaged(file);
  };

  const handleRemove = () => {
    if (stagedObjectUrl) {
      URL.revokeObjectURL(stagedObjectUrl);
      setStagedObjectUrl(null);
    }
    setRemoved(true);
    setValidationError(null);
    onAvatarRemoved();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        <UserAvatar
          src={previewUrl}
          firstName={firstName}
          lastName={lastName}
          email={email}
          size="lg"
        />
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 min-w-32"
            onClick={() => fileInputRef.current?.click()}
          >
            {hasAvatar ? "Change photo" : "Upload photo"}
          </Button>
          {hasAvatar && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11"
              onClick={handleRemove}
            >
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
      {validationError && (
        <p role="alert" className="text-destructive text-sm">
          {validationError}
        </p>
      )}
    </div>
  );
}
