import { AppError } from "@repo/db/errors";

const WEB_WORKER_HANGS_INSIDE_A_DIALOG = true;

export async function compressImage(file: File, maxWidthOrHeight: number): Promise<File> {
  const { default: imageCompression } = await import("browser-image-compression");

  const compressed = await imageCompression(file, {
    maxSizeMB: 1,
    maxWidthOrHeight,
    useWebWorker: !WEB_WORKER_HANGS_INSIDE_A_DIALOG,
    fileType: "image/webp",
  });

  if (compressed.size === 0) throw new AppError("image_invalid");

  return compressed;
}
