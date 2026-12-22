import { AppError } from "@repo/db/errors";

const WEB_WORKER_HANGS_INSIDE_A_DIALOG = true;

export interface CompressImageOptions {
  maxSizeMB?: number;
  maxWidthOrHeight?: number;
  fileType?: string;
}

export async function compressImage(file: File, opts?: CompressImageOptions): Promise<File> {
  const { default: imageCompression } = await import("browser-image-compression");

  const compressed = await imageCompression(file, {
    maxSizeMB: opts?.maxSizeMB ?? 1,
    maxWidthOrHeight: opts?.maxWidthOrHeight ?? 1920,
    useWebWorker: !WEB_WORKER_HANGS_INSIDE_A_DIALOG,
    fileType: opts?.fileType ?? "image/webp",
  });

  if (compressed.size === 0) {
    throw new AppError("image_invalid");
  }

  if (compressed.size > file.size) {
    return file;
  }

  return compressed as File;
}
