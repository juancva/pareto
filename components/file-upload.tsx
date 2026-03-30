"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { CheckCircle, FileUp, RotateCcw, Upload, XCircle } from "lucide-react";

import { cn } from "@/lib/utils";
import { useFileUpload } from "@/lib/hooks/use-file-upload";
import { FILE_UPLOAD_MAX_SIZE_BYTES, FILE_UPLOAD_MIME_TYPES } from "@/lib/storage/constants";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface FileUploadProps {
  /** Storage bucket name. Defaults to the files bucket. */
  bucket?: string;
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

/** Maps MIME types to human-readable file extension labels. */
const MIME_LABELS: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WebP",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
};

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
    reset();
    await retry();
    // After retry, check if error is still set (hook updates error state)
    // We rely on the hook's error state to determine success/failure
  }, [reset, retry]);

  // Re-sync state from hook after retry completes
  // The hook sets error to null on success or a message on failure
  const effectiveState: UploadState = (() => {
    if (state === "uploading" && !isUploading) {
      // Upload finished; determine outcome
      if (error) return "error";
      if (progress === 100) return "success";
    }
    if (state === "uploading" && isUploading) return "uploading";
    return state;
  })();

  const handleReset = useCallback(() => {
    setState("idle");
    setFileName(null);
    setFileSize(0);
    reset();
  }, [reset]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: handleDrop,
    accept: buildAcceptMap(accept),
    maxSize,
    maxFiles: 1,
    multiple: false,
    disabled: effectiveState === "uploading",
  });

  const maxSizeMB = Math.round(maxSize / 1_048_576);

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
      {...(effectiveState === "idle" ? getRootProps() : {})}
    >
      {effectiveState === "idle" && <input {...getInputProps()} />}

      {/* Idle state */}
      {effectiveState === "idle" && (
        <div className="flex flex-col items-center gap-2 text-center">
          <Upload className="text-muted-foreground size-8" aria-hidden="true" />
          <p className="text-foreground text-sm font-medium">
            {isDragActive ? "Drop your file here" : "Drag and drop or click to browse"}
          </p>
          <p className="text-muted-foreground text-xs">{getMimeLabels(accept)}</p>
          <p className="text-muted-foreground text-xs">Max {maxSizeMB} MB</p>
        </div>
      )}

      {/* Uploading state */}
      {effectiveState === "uploading" && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <FileUp className="text-primary size-5 shrink-0 animate-pulse" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-foreground truncate text-sm font-medium">{fileName}</p>
              <p className="text-muted-foreground text-xs">{formatBytes(fileSize)}</p>
            </div>
            <span
              className="text-foreground shrink-0 text-sm font-medium tabular-nums"
              aria-live="polite"
            >
              {progress}%
            </span>
          </div>
          <Progress value={progress} aria-label="Upload progress" />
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
        <div className="flex flex-col items-center gap-3 text-center">
          <XCircle className="text-destructive size-5" aria-hidden="true" />
          <p className="text-destructive text-sm">{error ?? "Upload failed"}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleRetry}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Retry
            </Button>
            <Button variant="ghost" size="sm" onClick={handleReset}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
