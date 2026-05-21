"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import { uploadAvatar, getPublicAvatarUrl } from "@/lib/storage/avatars";
import { reportError } from "@/lib/observability";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/** Map raw upload errors to user-friendly messages. Raw error still goes to reportError. */
function toUserMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/bucket not found/i.test(msg)) return "Avatar storage is misconfigured. Contact support.";
  if (/row-level security|not authorized|permission/i.test(msg))
    return "You do not have permission to upload this avatar.";
  if (/payload too large|exceeded|too large/i.test(msg)) return "File is too large.";
  if (/timed out/i.test(msg)) return "Upload timed out. Please try again.";
  if (/network|fetch/i.test(msg)) return "Network error. Check your connection and try again.";
  return "Failed to upload avatar. Please try again.";
}

export interface AvatarUploaderProps {
  userId: string;
  currentAvatarUrl: string | null;
  firstName: string;
  lastName: string;
  email?: string;
  onAvatarChange: (newUrl: string | null) => void;
  onUploadStateChange?: (isUploading: boolean) => void;
}

/**
 * Reusable avatar upload widget. Manages upload state internally.
 * Calls onAvatarChange with the signed URL on upload success, or null on remove.
 * Does NOT persist changes — the caller is responsible for persisting via RPC.
 * Margin-free: outer spacing is the parent's responsibility.
 */
export function AvatarUploader({
  userId,
  currentAvatarUrl,
  firstName,
  lastName,
  email,
  onAvatarChange,
  onUploadStateChange,
}: AvatarUploaderProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const setUploading = (value: boolean) => {
    setIsUploading(value);
    onUploadStateChange?.(value);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || isUploading) return;

    // Reset so same file can be re-selected
    e.target.value = "";

    if (file.size > MAX_FILE_SIZE) {
      setAvatarError("File must be smaller than 5 MB.");
      return;
    }

    setAvatarError(null);
    setUploading(true);

    // 30s global timeout. Promise.race does not cancel the inner upload, so an
    // orphaned {userId}/avatar.webp may persist on timeout. Acceptable trade-off:
    // RLS scopes the path to the user/admin, upsert: true overwrites on retry.
    const globalTimeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Upload timed out. Please try again.")), 30_000),
    );

    try {
      const publicUrl = await Promise.race([
        (async () => {
          const path = await uploadAvatar(file, userId);
          // Cache-bust so the browser re-fetches after upsert (same URL otherwise).
          return `${getPublicAvatarUrl(path)}?t=${Date.now()}`;
        })(),
        globalTimeout,
      ]);
      onAvatarChange(publicUrl);
      toast.success("Avatar updated.");
    } catch (err: unknown) {
      setAvatarError(toUserMessage(err));
      reportError(err instanceof Error ? err : new Error("Avatar upload failed"), {
        userId,
        fileName: file.name,
        stage: "avatar-upload",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = () => {
    setAvatarError(null);
    onAvatarChange(null);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        <UserAvatar
          src={currentAvatarUrl}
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
            disabled={isUploading}
            className="min-h-11 min-w-32"
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploading ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Uploading...
              </>
            ) : (
              "Upload photo"
            )}
          </Button>
          {currentAvatarUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11"
              disabled={isUploading}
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
          onChange={handleUpload}
        />
      </div>
      {avatarError && (
        <p role="alert" className="text-destructive text-sm">
          {avatarError}
        </p>
      )}
    </div>
  );
}
