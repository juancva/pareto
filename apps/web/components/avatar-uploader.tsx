"use client";

import { useRef, type ChangeEvent } from "react";
import { Pencil } from "lucide-react";
import { errorText } from "@repo/db/errors";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import { ACCEPTED_IMAGE_TYPES, type useStagedAvatar } from "@/lib/hooks/use-staged-avatar";

interface AvatarUploaderProps {
  avatar: ReturnType<typeof useStagedAvatar>;
  savedUrl: string | null;
  firstName: string;
  lastName: string;
  email: string;
}

export function AvatarUploader({
  avatar,
  savedUrl,
  firstName,
  lastName,
  email,
}: AvatarUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const shownUrl = avatar.shownUrl(savedUrl);
  const hasAvatar = shownUrl !== null;

  const handleSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) avatar.choose(file);
  };

  const openFilePicker = () => fileInputRef.current?.click();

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
            src={shownUrl}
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
            <Button type="button" variant="ghost" size="default" onClick={avatar.remove}>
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
        {avatar.problem && errorText(avatar.problem)}
      </p>
    </div>
  );
}
