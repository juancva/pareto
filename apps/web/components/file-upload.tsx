"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { CheckCircle, FileUp, RotateCcw, Upload, XCircle } from "lucide-react";

import { cn } from "@pareto/utils";
import { VALIDATION_ERROR_PREFIXES } from "@pareto/storage";
import { useFileUpload } from "@/lib/hooks/use-file-upload";
import {
  FILE_UPLOAD_MAX_SIZE_BYTES,
  FILE_UPLOAD_MIME_TYPES,
  MIME_LABELS,
} from "@/lib/storage/constants";
import { Button } from "@/components/ui/button";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface FileUploadProps {
  /** Storage bucket name. Defaults to the files bucket. */
  bucket?: "files" | "temp";
  /** Entity type for path generation (e.g., "documents", "invoices"). */
  entityType?: string;
  /** Callback fired after a successful upload with fileId and path. */
  onUploadComplete?: (result: { fileId: string; path: string }) => void;
  /** Allowed MIME types. Defaults to FILE_UPLOAD_MIME_TYPES. */
  accept?: readonly string[];
  /** Maximum file size in bytes. Defaults to FILE_UPLOAD_MAX_SIZE_BYTES. */
  maxSize?: number;
  /** Additional CSS classes for the root container. */
  className?: string;
}

type UploadState = "idle" | "uploading" | "success" | "error";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[i]}`;
}

function getMimeLabels(mimeTypes: readonly string[]): string {
  return mimeTypes.map((mime) => MIME_LABELS[mime] ?? mime).join(", ");
}

function buildAcceptMap(mimeTypes: readonly string[]): Record<string, string[]> {
  return mimeTypes.reduce<Record<string, string[]>>((acc, mime) => ({ ...acc, [mime]: [] }), {});
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/** Reusable file upload component with drag-and-drop, progress, and retry. */
export function FileUpload({
  bucket,
  entityType,
  onUploadComplete,
  accept = FILE_UPLOAD_MIME_TYPES,
  maxSize = FILE_UPLOAD_MAX_SIZE_BYTES,
  className,
}: FileUploadProps) {
  const { upload, isUploading, progress, error, reset, retry } = useFileUpload({
    bucket,
    maxSize,
    accept,
    entityType,
  });

  const [state, setState] = useState<UploadState>("idle");
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number>(0);

  const handleDrop = useCallback(
    async (acceptedFiles: File[]) => {
      const file = acceptedFiles[0];
      if (!file) return;

      setFileName(file.name);
      setFileSize(file.size);
      setState("uploading");

      const result = await upload(file);

      if (result) {
        setState("success");
        onUploadComplete?.(result);
      } else {
        setState("error");
      }
    },
    [upload, onUploadComplete],
  );

  const handleRetry = useCallback(async () => {
    setState("uploading");
    const result = await retry();
    if (result) {
      setState("success");
      onUploadComplete?.(result);
    }
  }, [retry, onUploadComplete]);

  // Derive effective state from hook signals (avoids stale local state after retry)
  let effectiveState: UploadState = state;
  if (state === "uploading" && !isUploading) {
    if (error) {
      effectiveState = "error";
    } else if (progress === 100) {
      effectiveState = "success";
    }
  }

  const handleReset = useCallback(() => {
    setState("idle");
    setFileName(null);
    setFileSize(0);
    reset();
  }, [reset]);

  const [rejectionError, setRejectionError] = useState<string | null>(null);
  const maxSizeMB = Math.round(maxSize / 1_048_576);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (accepted) => {
      setRejectionError(null);
      handleDrop(accepted);
    },
    onDropRejected: (rejections) => {
      const firstError = rejections[0]?.errors[0];
      if (firstError?.code === "file-too-large") {
        setRejectionError(`File exceeds the ${maxSizeMB} MB limit.`);
      } else if (firstError?.code === "file-invalid-type") {
        setRejectionError("This file type is not supported.");
      } else {
        setRejectionError(firstError?.message ?? "File was rejected.");
      }
    },
    accept: buildAcceptMap(accept),
    maxSize,
    maxFiles: 1,
    multiple: false,
    disabled: effectiveState === "uploading",
  });

  return (
    <div
      className={cn(
        "w-full rounded-lg border-2 border-dashed p-6 transition-colors",
        effectiveState === "idle" && "border-border bg-card",
        effectiveState === "idle" && isDragActive && "border-primary bg-primary/5",
        effectiveState === "uploading" && "border-border bg-card",
        effectiveState === "success" && "border-success bg-success/5",
        effectiveState === "error" && "border-destructive bg-destructive/5",
        className,
      )}
      {...(effectiveState === "idle"
        ? getRootProps({
            role: "button",
            tabIndex: 0,
            "aria-label": "Upload file by clicking or dragging",
          })
        : {})}
    >
      {effectiveState === "idle" && <input {...getInputProps()} aria-label="Upload file" />}

      {/* Idle state */}
      {effectiveState === "idle" && (
        <div className="flex flex-col items-center gap-2 text-center">
          <Upload className="text-muted-foreground size-8" aria-hidden="true" />
          <p className="text-foreground text-sm font-medium">
            {isDragActive ? "Drop your file here" : "Drag and drop or click to browse"}
          </p>
          <p className="text-muted-foreground text-xs">{getMimeLabels(accept)}</p>
          <p className="text-muted-foreground text-xs">Max {maxSizeMB} MB</p>
          {rejectionError && (
            <p className="text-destructive text-xs" role="alert">
              {rejectionError}
            </p>
          )}
        </div>
      )}

      {/* Uploading state */}
      {effectiveState === "uploading" && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <FileUp
              className="text-primary size-5 shrink-0 motion-safe:animate-pulse"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-foreground truncate text-sm font-medium">{fileName}</p>
              <p className="text-muted-foreground text-xs">{formatBytes(fileSize)}</p>
            </div>
            <span className="text-muted-foreground shrink-0 text-xs" aria-live="polite">
              Uploading…
            </span>
          </div>
          {/* Indeterminate by design: signed-URL upload exposes no byte-level
              events (ADR-0090). The Radix Progress primitive renders empty
              without a value, so we use a custom bar with a CSS keyframe. */}
          <div
            role="progressbar"
            aria-label="Upload progress"
            aria-valuetext="Uploading"
            aria-busy="true"
            className="bg-muted relative h-1.5 w-full overflow-hidden rounded-full"
          >
            <div
              className="bg-primary absolute inset-y-0 w-1/3 rounded-full"
              style={{ animation: "indeterminate 1.5s ease-in-out infinite" }}
            />
          </div>
        </div>
      )}

      {/* Success state */}
      {effectiveState === "success" && (
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <CheckCircle className="text-success size-5 shrink-0" aria-hidden="true" />
            <p className="text-foreground truncate text-sm font-medium">{fileName} uploaded</p>
          </div>
          <Button variant="ghost" size="sm" onClick={handleReset} className="shrink-0">
            Upload another
          </Button>
        </div>
      )}

      {/* Error state */}
      {effectiveState === "error" && (
        <div
          role="alert"
          aria-live="assertive"
          className="flex flex-col items-center gap-3 text-center"
        >
          <XCircle className="text-destructive size-5" aria-hidden="true" />
          <p className="text-destructive text-sm">{error ?? "Upload failed"}</p>
          <div className="flex gap-2">
            {/* Only retryable errors show the Retry button. Validation errors
                (wrong MIME type, file too large) cannot succeed on retry. */}
            {error && !VALIDATION_ERROR_PREFIXES.some((msg) => error.startsWith(msg)) && (
              <Button variant="outline" size="sm" onClick={handleRetry}>
                <RotateCcw className="size-4" aria-hidden="true" />
                Retry
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={handleReset}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
