"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { reportError } from "@/lib/observability";
import { createUploadUrl } from "@/lib/storage/file-actions";
import {
  FILES_BUCKET,
  FILE_UPLOAD_MAX_SIZE_BYTES,
  FILE_UPLOAD_MIME_TYPES,
  IMAGE_COMPRESSION_OPTIONS,
  UPLOAD_MAX_RETRIES,
  UPLOAD_RETRY_DELAYS_MS,
} from "@/lib/storage/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface UseFileUploadOptions {
  /** Storage bucket name. Defaults to FILES_BUCKET ("files"). */
  bucket?: string;
  /** Maximum file size in bytes. Defaults to FILE_UPLOAD_MAX_SIZE_BYTES. */
  maxSize?: number;
  /** Allowed MIME types. Defaults to FILE_UPLOAD_MIME_TYPES. */
  accept?: readonly string[];
  /** Compress images client-side before upload. Defaults to true. */
  compressImages?: boolean;
  /** Entity type for path generation (e.g., "documents", "invoices"). */
  entityType?: string;
}

interface UploadResult {
  fileId: string;
  path: string;
}

interface UseFileUploadReturn {
  /** Uploads a file through the signed-URL flow. Returns result or null on failure. */
  upload: (file: File) => Promise<UploadResult | null>;
  /** Whether an upload is currently in progress. */
  isUploading: boolean;
  /** Upload progress from 0 to 100. */
  progress: number;
  /** User-friendly error message, or null. */
  error: string | null;
  /** Clears the error state. */
  reset: () => void;
  /** Retries the last failed upload. Returns result or null on failure. */
  retry: () => Promise<UploadResult | null>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isImageMime(mime: string): boolean {
  return mime.startsWith("image/");
}

async function compressImage(file: File): Promise<File> {
  const { default: imageCompression } = await import("browser-image-compression");
  const compressed = await imageCompression(file, IMAGE_COMPRESSION_OPTIONS);
  if (compressed.size === 0) {
    throw new Error("Image compression produced an empty file.");
  }
  return compressed as File;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/** Manages file uploads via signed URLs with client-side validation, image compression, and retry. */
export function useFileUpload(options?: UseFileUploadOptions): UseFileUploadReturn {
  const bucket = options?.bucket ?? FILES_BUCKET;
  const maxSize = options?.maxSize ?? FILE_UPLOAD_MAX_SIZE_BYTES;
  const accept = options?.accept ?? FILE_UPLOAD_MIME_TYPES;
  const compressImages = options?.compressImages ?? true;
  const entityType = options?.entityType;

  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const lastFileRef = useRef<File | null>(null);
  const acceptSet = useRef(new Set<string>(accept));

  useEffect(() => {
    acceptSet.current = new Set<string>(accept);
  }, [accept]);

  const reset = useCallback(() => {
    setError(null);
    setProgress(0);
  }, []);

  const upload = useCallback(
    async (file: File): Promise<UploadResult | null> => {
      lastFileRef.current = file;
      setError(null);
      setProgress(0);

      // --- Client-side validation (fast fail) ---
      if (!acceptSet.current.has(file.type)) {
        setError("This file type is not supported.");
        return null;
      }
      if (file.size <= 0 || file.size > maxSize) {
        const maxMB = Math.round(maxSize / 1_048_576);
        setError(`File must be smaller than ${maxMB} MB.`);
        return null;
      }

      setIsUploading(true);

      try {
        // --- Optional image compression ---
        let fileToUpload: File = file;
        if (compressImages && isImageMime(file.type)) {
          fileToUpload = await compressImage(file);
        }

        // --- Get signed upload URL via Server Action ---
        const result = await createUploadUrl(
          bucket,
          file.name,
          fileToUpload.type,
          fileToUpload.size,
          entityType,
        );

        if (result.error) {
          setError(result.error.message);
          return null;
        }

        const { token, path, fileId } = result.data;

        // --- Upload to storage with retries ---
        let lastUploadError: Error | null = null;

        for (let attempt = 0; attempt <= UPLOAD_MAX_RETRIES; attempt++) {
          if (attempt > 0) {
            await delay(UPLOAD_RETRY_DELAYS_MS[attempt - 1]);
          }

          try {
            const supabase = createClient();
            const { error: uploadError } = await supabase.storage
              .from(bucket)
              .uploadToSignedUrl(path, token, fileToUpload, {
                contentType: fileToUpload.type,
              });

            if (uploadError) {
              lastUploadError = new Error(uploadError.message);
              continue;
            }

            // Success
            setProgress(100);
            return { fileId, path };
          } catch (err) {
            lastUploadError = err instanceof Error ? err : new Error(String(err));
          }
        }

        // All retries exhausted
        setError("Upload failed after multiple attempts. Please try again.");
        if (lastUploadError) {
          reportError(lastUploadError, { source: "useFileUpload", bucket });
        }
        return null;
      } catch (err) {
        const message = err instanceof Error ? err.message : "An unexpected error occurred.";
        setError(message);
        return null;
      } finally {
        setIsUploading(false);
      }
    },
    [bucket, maxSize, compressImages, entityType],
  );

  const retry = useCallback(async (): Promise<UploadResult | null> => {
    if (lastFileRef.current) {
      return upload(lastFileRef.current);
    }
    return null;
  }, [upload]);

  return { upload, isUploading, progress, error, reset, retry };
}
