"use client";

/**
 * React state wrapper around @pareto/storage's uploadFile.
 * Owns: isUploading, progress, error, retry, reset.
 * Delegates: signed-URL flow, compression, validation, timeouts -> uploadFile().
 *
 * Cross-platform note: the underlying uploadFile function is shared with mobile.
 * This hook is web-only (useState/useCallback/useRef) and lives in apps/web/lib/hooks.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { uploadFile } from "@pareto/storage";
import { reportError } from "@/lib/observability";
import {
  FILES_BUCKET,
  FILE_UPLOAD_MAX_SIZE_BYTES,
  FILE_UPLOAD_MIME_TYPES,
} from "@/lib/storage/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface UseFileUploadOptions {
  /** Storage bucket name. Defaults to FILES_BUCKET ("files"). */
  bucket?: "files" | "temp";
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

      // Fast-fail: client-side validation before any network call.
      // uploadFile does the same checks, but doing them here lets us
      // return null (hook contract) instead of throwing.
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
        const result = await uploadFile(file, {
          bucket,
          mime: accept,
          maxSize,
          compressIfImage: compressImages,
          entityType,
        });

        setProgress(100);
        return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : "An unexpected error occurred.";
        setError(message);
        if (err instanceof Error) {
          reportError(err, { source: "useFileUpload", bucket });
        }
        return null;
      } finally {
        setIsUploading(false);
      }
    },
    [bucket, maxSize, accept, compressImages, entityType],
  );

  const retry = useCallback(async (): Promise<UploadResult | null> => {
    if (lastFileRef.current) {
      return upload(lastFileRef.current);
    }
    return null;
  }, [upload]);

  return { upload, isUploading, progress, error, reset, retry };
}
