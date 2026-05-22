/**
 * Web image compression wrapper.
 * Mobile sibling: compress-image.native.ts (Metro auto-resolves on RN).
 *
 * L1 lesson from avatar upload: useWebWorker must default to false.
 *
 * Background: with useWebWorker:true, the compression promise never resolves
 * when invoked from inside a Radix Dialog portal (admin Edit user dialog).
 * Suspected cause: Next.js Turbopack worker chunking + dynamic import interaction.
 * CSP is NOT the cause (worker-src 'self' blob: is present in next.config.ts).
 * Main-thread compression of a 400px webp from <5MB input is ~300-800ms on
 * desktop, up to 2-4s on low-end mobile. Tracked as DEBT.
 * See commits 1c246c3, 7acf28c.
 *
 * Shared by avatar adapter (400px max) and file adapter (1920px max).
 */

export interface CompressImageOptions {
  maxSizeMB?: number;
  maxWidthOrHeight?: number;
  fileType?: string;
}

/**
 * Compresses an image File using browser-image-compression.
 * Defaults useWebWorker to false (L1 gotcha — see module comment).
 * Throws if compression produces an empty file.
 */
export async function compressImage(file: File, opts?: CompressImageOptions): Promise<File> {
  const { default: imageCompression } = await import("browser-image-compression");

  const compressed = await imageCompression(file, {
    maxSizeMB: opts?.maxSizeMB ?? 1,
    maxWidthOrHeight: opts?.maxWidthOrHeight ?? 1920,
    // L1: useWebWorker:false required — web workers hang inside Radix Dialog
    // portals due to Next.js Turbopack worker chunking + dynamic import.
    // DO NOT change to true without verifying Dialog upload still works.
    useWebWorker: false,
    fileType: opts?.fileType ?? "image/webp",
  });

  if (compressed.size === 0) {
    throw new Error("Image compression produced an empty file.");
  }

  // Fallback: if "compression" produced a larger file than the original
  // (common for already-optimized small PNGs converted to webp), return the
  // original. Forks shipping file uploads from screenshots, app-generated
  // PNGs, or small icons would otherwise upload an inflated payload.
  if (compressed.size > file.size) {
    return file;
  }

  return compressed as File;
}
