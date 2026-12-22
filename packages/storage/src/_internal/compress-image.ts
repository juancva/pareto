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
    // WHY: a web worker hangs forever inside a Radix Dialog portal under Turbopack.
    useWebWorker: false,
    fileType: opts?.fileType ?? "image/webp",
  });

  if (compressed.size === 0) {
    throw new Error("Image compression produced an empty file.");
  }

  if (compressed.size > file.size) {
    return file;
  }

  return compressed as File;
}
