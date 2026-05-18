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
  /**
   * Upload progress as a coarse binary signal: 0 while uploading
   * (treat as indeterminate), 100 on success. Intermediate values are
   * not emitted because the signed-URL upload exposes no byte-level
   * events (ADR-0090).
   */
  progress: 0 | 100;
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
  const [progress, setProgress] = useState<0 | 100>(0);
  const [error, setError] = useState<string | null>(null);

  const lastFileRef = useRef<File | null>(null);

  // Mirror props in a ref so upload() reads current values without forcing the
  // useCallback identity to change on every parent render (which would re-run
  // useDropzone wiring in the consumer component). React 19 allows ref writes
  // during the first render (initialization on the line below); subsequent
  // updates run in useEffect to comply with "no ref writes during re-render".
  const optsRef = useRef({ bucket, maxSize, accept, compressImages, entityType });
  useEffect(() => {
    optsRef.current = { bucket, maxSize, accept, compressImages, entityType };
  }, [bucket, maxSize, accept, compressImages, entityType]);

  const reset = useCallback(() => {
    setError(null);
    setProgress(0);
  }, []);

  // Stable identity: deps array is empty. Inputs flow via optsRef.
  // uploadFile() in @pareto/storage already validates MIME + size and throws
  // user-friendly messages via toUploadUserMessage; the catch below maps the
  // throw to the hook's null-return contract.
  const upload = useCallback(async (file: File): Promise<UploadResult | null> => {
    lastFileRef.current = file;
    setError(null);
    setProgress(0);
    setIsUploading(true);

    const { bucket, maxSize, accept, compressImages, entityType } = optsRef.current;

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
      const message =
        err instanceof Error && err.message ? err.message : "Upload failed. Please try again.";
      setError(message);
      if (err instanceof Error) {
        reportError(err, { source: "useFileUpload", bucket });
      }
      return null;
    } finally {
      setIsUploading(false);
    }
  }, []);

  const retry = useCallback(async (): Promise<UploadResult | null> => {
    if (lastFileRef.current) {
      return upload(lastFileRef.current);
    }
    return null;
  }, [upload]);

  return { upload, isUploading, progress, error, reset, retry };
}
