"use client";

import { useRef, useState, useEffect } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
// Mirror the file input's `accept` list. `image/*` would also let through SVG
// (an XSS-adjacent format) and other unsupported types; gate on the exact set.
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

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
 *   - removed -> null (show initials fallback)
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

  // Ref tracks the current blob URL so the unmount cleanup always sees the
  // latest value, avoiding the stale-closure bug where an empty-deps useEffect
  // captures the initial null at mount time and never revokes a later blob.
  const stagedObjectUrlRef = useRef<string | null>(null);

  // When the server URL changes after a successful save, reset staged state so
  // the new server value becomes the baseline. Revoke the blob URL to free memory.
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

  // Cleanup blob URL on unmount. Reads from the ref so it always sees the
  // current URL regardless of when the component unmounts.
  useEffect(() => {
    return () => {
      if (stagedObjectUrlRef.current) URL.revokeObjectURL(stagedObjectUrlRef.current);
    };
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

    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setValidationError("Accepted formats: JPEG, PNG, WebP, GIF.");
      return;
    }

    // Revoke previous blob URL before creating a new one.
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
      {/* Always rendered with empty:hidden so assistive tech has a stable
          live region to announce validation errors without DOM thrash. */}
      <p role="alert" aria-live="assertive" className="text-destructive text-sm empty:hidden">
        {validationError ?? ""}
      </p>
    </div>
  );
}
